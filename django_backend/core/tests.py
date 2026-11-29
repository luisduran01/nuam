import json
import os
import uuid
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import TestCase, override_settings
from rest_framework.test import APIClient
from supabase_auth.errors import AuthInvalidJwtError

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
        self.assertEqual(response.data['required_fields'], ['supabaseAccessToken'])

    def test_post_rejects_direct_email_and_password(self):
        response = self.client.post(
            '/api/auth/login',
            {'email': 'unknown@example.com', 'password': 'invalid-password'},
            format='json',
        )

        self.assertEqual(response.status_code, 400)

    def test_post_requires_supabase_configuration(self):
        with patch('core.views.get_supabase_client', return_value=None):
            response = self.client.post(
                '/api/auth/login',
                {'supabaseAccessToken': 'supabase-token'},
                format='json',
            )

        self.assertEqual(response.status_code, 503)

    @patch('core.views.get_supabase_client')
    def test_post_rejects_invalid_supabase_token(self, get_supabase_client):
        auth = SimpleNamespace(get_user=Mock(side_effect=AuthInvalidJwtError('invalid')))
        get_supabase_client.return_value = SimpleNamespace(auth=auth)

        response = self.client.post(
            '/api/auth/login',
            {'supabaseAccessToken': 'invalid-token'},
            format='json',
        )

        self.assertEqual(response.status_code, 401)
        self.assertEqual(NuamUser.objects.count(), 0)

    @patch('core.views.get_supabase_client')
    def test_post_provisions_consultor_from_supabase_identity(self, get_supabase_client):
        auth_uid = uuid.uuid4()
        auth_user = SimpleNamespace(
            id=auth_uid,
            email='Consultor@example.com',
            user_metadata={'full_name': 'Supabase Consultor'},
        )
        auth = SimpleNamespace(
            get_user=Mock(return_value=SimpleNamespace(user=auth_user))
        )
        get_supabase_client.return_value = SimpleNamespace(auth=auth)

        response = self.client.post(
            '/api/auth/login',
            {'supabaseAccessToken': 'valid-token'},
            format='json',
        )

        user = NuamUser.objects.get(auth_uid=auth_uid)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['email'], 'consultor@example.com')
        self.assertEqual(response.data['user']['role'], 'consultor')
        self.assertEqual(user.full_name, 'Supabase Consultor')
        self.assertFalse(user.has_usable_password())
        auth.get_user.assert_called_once_with('valid-token')

    @patch('core.views.get_supabase_client')
    def test_post_links_existing_user_without_changing_assigned_role(self, get_supabase_client):
        auth_uid = uuid.uuid4()
        user = NuamUser.objects.create_user(
            email='admin@example.com',
            password='local-password',
            full_name='NUAM Admin',
            role='admin',
            market='CL',
        )
        auth_user = SimpleNamespace(
            id=auth_uid,
            email=user.email,
            user_metadata={},
        )
        auth = SimpleNamespace(
            get_user=Mock(return_value=SimpleNamespace(user=auth_user))
        )
        get_supabase_client.return_value = SimpleNamespace(auth=auth)

        response = self.client.post(
            '/api/auth/login',
            {'supabaseAccessToken': 'valid-token'},
            format='json',
        )

        user.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(user.auth_uid, auth_uid)
        self.assertEqual(response.data['user']['role'], 'admin')
        self.assertEqual(user.market, 'CL')

    @patch('core.views.get_supabase_client')
    def test_post_refuses_to_link_an_identity_already_owned_by_another_user(
        self, get_supabase_client
    ):
        auth_uid = uuid.uuid4()
        NuamUser.objects.create_user(
            email='linked@example.com',
            password='local-password',
            full_name='Linked user',
            auth_uid=auth_uid,
        )
        auth_user = SimpleNamespace(
            id=uuid.uuid4(),
            email='linked@example.com',
            user_metadata={},
        )
        auth = SimpleNamespace(
            get_user=Mock(return_value=SimpleNamespace(user=auth_user))
        )
        get_supabase_client.return_value = SimpleNamespace(auth=auth)

        response = self.client.post(
            '/api/auth/login',
            {'supabaseAccessToken': 'valid-token'},
            format='json',
        )

        self.assertEqual(response.status_code, 409)

    @patch('core.views.get_supabase_client')
    def test_post_rejects_inactive_profile(self, get_supabase_client):
        auth_uid = uuid.uuid4()
        user = NuamUser.objects.create_user(
            email='inactive@example.com',
            password=None,
            full_name='Inactive user',
            auth_uid=auth_uid,
            active=False,
        )
        auth_user = SimpleNamespace(
            id=auth_uid,
            email=user.email,
            user_metadata={},
        )
        auth = SimpleNamespace(
            get_user=Mock(return_value=SimpleNamespace(user=auth_user))
        )
        get_supabase_client.return_value = SimpleNamespace(auth=auth)

        response = self.client.post(
            '/api/auth/login',
            {'supabaseAccessToken': 'valid-token'},
            format='json',
        )

        self.assertEqual(response.status_code, 403)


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
    def test_assistant_uses_free_local_fallback_without_provider_key(self):
        response = self.client.post(
            '/api/ai/assistant',
            {'message': 'Resume mis calificaciones.'},
            format='json',
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['model'], 'nuam-local-context')
        self.assertIn('Resumen operativo NUAM', response.data['response'])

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


class UserAndQualificationPersistenceTests(TestCase):
    def setUp(self):
        self.admin = NuamUser.objects.create_superuser(
            email='admin@nuam.com',
            password='admin-password-123',
            full_name='Admin Principal',
        )
        self.client = APIClient()
        self.client.force_authenticate(self.admin)

    def test_create_user_and_partial_put_persist_in_database(self):
        create_res = self.client.post(
            '/api/users',
            {
                'email': 'Nuevo.Operador@NUAM.com',
                'fullName': 'Nuevo Operador',
                'role': 'admin',
                'market': 'CL',
                'password': 'clave-segura-2026',
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, 201)
        user_id = create_res.data['id']

        created = NuamUser.objects.get(id=user_id)
        self.assertEqual(created.email, 'nuevo.operador@nuam.com')
        self.assertEqual(created.username, 'nuevo.operador@nuam.com')
        self.assertTrue(created.is_staff)
        self.assertTrue(created.is_superuser)
        self.assertTrue(created.is_active)
        self.assertTrue(created.check_password('clave-segura-2026'))

        # Partial PUT without email (mirrors portal.js & frontend api.ts)
        edit_res = self.client.put(
            f'/api/users/{user_id}',
            {'fullName': 'Operador Editado', 'role': 'operador', 'market': 'PE'},
            format='json',
        )
        self.assertEqual(edit_res.status_code, 200)
        created.refresh_from_db()
        self.assertEqual(created.full_name, 'Operador Editado')
        self.assertEqual(created.role, 'operador')
        self.assertEqual(created.market, 'PE')
        self.assertFalse(created.is_staff)

        # Partial PUT toggling active only
        toggle_res = self.client.put(
            f'/api/users/{user_id}',
            {'active': False},
            format='json',
        )
        self.assertEqual(toggle_res.status_code, 200)
        created.refresh_from_db()
        self.assertFalse(created.active)
        self.assertFalse(created.is_active)

    def test_qualification_create_and_partial_approve_put_persist(self):
        res = self.client.post(
            '/api/qualifications',
            {
                'emisor': 'Emisor Persistente S.A.',
                'rutEmisor': '76.123.456-7',
                'mercado': 'CL',
                'ejercicio': 2025,
                'tipoRenta': 'Dividendos Ordinarios DJ1948',
                'montoBruto': 50000000,
                'factor8': 0.25,
                'factor10': 0.12,
                'factor15': 0.04,
                'estado': 'BORRADOR',
            },
            format='json',
        )
        self.assertEqual(res.status_code, 201)
        qual_id = res.data['id']

        # Partial PUT approving status
        approve_res = self.client.put(
            f'/api/qualifications/{qual_id}',
            {'estado': 'VIGENTE'},
            format='json',
        )
        self.assertEqual(approve_res.status_code, 200)
        qual = TaxQualification.objects.get(id=qual_id)
        self.assertEqual(qual.estado, 'VIGENTE')

    def test_admin_creation_form_persists_normalized_user(self):
        from .admin import NuamUserCreationForm

        form = NuamUserCreationForm(
            data={
                'email': 'Admin.Nuevo@NUAM.com',
                'full_name': 'Admin Nuevo',
                'role': 'admin',
                'market': 'REGIONAL',
                'active': True,
                'password1': 'NuamClaveSegura#2026',
                'password2': 'NuamClaveSegura#2026',
            }
        )
        self.assertTrue(form.is_valid(), form.errors)
        saved = form.save()
        fetched = NuamUser.objects.get(pk=saved.pk)
        self.assertEqual(fetched.email, 'admin.nuevo@nuam.com')
        self.assertEqual(fetched.username, 'admin.nuevo@nuam.com')
        self.assertTrue(fetched.is_staff)
        self.assertTrue(fetched.is_superuser)
        self.assertTrue(fetched.is_active)

