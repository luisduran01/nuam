import json
import os
from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient

from .models import NuamUser, TaxQualification


class LandingPageTests(TestCase):
    def test_root_displays_nuam_services_and_health_route(self):
        response = self.client.get('/')

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'Operaciones claras. Decisiones con respaldo.')
        self.assertContains(response, '/api/health')
        self.assertContains(response, 'Servicios disponibles')


class LoginEndpointTests(TestCase):
    def setUp(self):
        self.client = APIClient()

    def test_get_explains_login_is_submitted_with_post(self):
        response = self.client.get('/api/auth/login')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['method'], 'POST')
        self.assertEqual(response.data['required_fields'], ['email', 'password'])

    def test_post_still_authenticates_credentials(self):
        response = self.client.post(
            '/api/auth/login',
            {'email': 'unknown@example.com', 'password': 'invalid-password'},
            format='json',
        )

        self.assertEqual(response.status_code, 401)


@override_settings(
    CACHES={'default': {'BACKEND': 'django.core.cache.backends.locmem.LocMemCache'}}
)
class AssistantApiTests(TestCase):
    def setUp(self):
        self.user = NuamUser.objects.create_user(
            email='consultor@example.com',
            password='test-password',
            full_name='Consultor',
            market='CL',
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    @patch.dict(os.environ, {'GROQ_API_KEY': 'test-key'})
    @patch('core.views.Groq')
    def test_assistant_uses_market_context_without_emitter_tax_id(self, groq_client):
        TaxQualification.objects.create(
            emisor='Emisor CL',
            rut_emisor='11.111.111-1',
            mercado='CL',
            ejercicio=2025,
            tipo_renta='Dividendos',
            monto_bruto='1200.00',
            owner=self.user,
            created_by_name=self.user.full_name,
        )
        TaxQualification.objects.create(
            emisor='Emisor CO',
            rut_emisor='22.222.222-2',
            mercado='CO',
            ejercicio=2025,
            tipo_renta='Dividendos',
            monto_bruto='900.00',
            owner=self.user,
            created_by_name=self.user.full_name,
        )
        groq_client.return_value.chat.completions.create.return_value = SimpleNamespace(
            choices=[
                SimpleNamespace(
                    message=SimpleNamespace(content='Hay una calificación en CL.')
                )
            ]
        )

        response = self.client.post(
            '/api/ai/assistant',
            {'message': 'Resume mis calificaciones.'},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['response'], 'Hay una calificación en CL.')
        context = json.loads(groq_client.return_value.chat.completions.create.call_args.kwargs[
            'messages'
        ][1]['content'])
        self.assertEqual(context['calificaciones']['total'], 1)
        self.assertEqual(
            context['calificaciones']['registros_recientes'][0]['emisor'],
            'Emisor CL',
        )
        self.assertNotIn('rut_emisor', context['calificaciones']['registros_recientes'][0])
        self.assertNotIn('11.111.111-1', json.dumps(context))

    def test_assistant_rejects_empty_message(self):
        response = self.client.post(
            '/api/ai/assistant',
            {'message': '   '},
            format='json',
        )

        self.assertEqual(response.status_code, 400)

    @patch.dict(os.environ, {'GROQ_API_KEY': ''})
    def test_assistant_reports_missing_provider_key(self):
        response = self.client.post(
            '/api/ai/assistant',
            {'message': 'Resume mis calificaciones.'},
            format='json',
        )

        self.assertEqual(response.status_code, 503)

    @patch.dict(os.environ, {'GROQ_API_KEY': 'test-key'})
    @patch('core.views.Groq')
    def test_assistant_throttles_after_ten_requests_per_hour(self, groq_client):
        groq_client.return_value.chat.completions.create.return_value = SimpleNamespace(
            choices=[
                SimpleNamespace(message=SimpleNamespace(content='Respuesta de prueba.'))
            ]
        )

        for _ in range(10):
            response = self.client.post(
                '/api/ai/assistant',
                {'message': '¿Cuál es el estado?'},
                format='json',
            )
            self.assertEqual(response.status_code, 200)

        response = self.client.post(
            '/api/ai/assistant',
            {'message': '¿Cuál es el estado?'},
            format='json',
        )

        self.assertEqual(response.status_code, 429)
