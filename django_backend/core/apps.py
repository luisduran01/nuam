import copy
import sys
from django.apps import AppConfig


def patch_django_context_copy_for_python_315():
    """
    En Python 3.14+/3.15, copy(super()) o super().__copy__() arroja AttributeError
    en django.template.context.BaseContext. Se parchea preservando __dict__ completo
    (incluyendo RequestContext.request, _processors y _processors_index) para evitar
    errores 500 al renderizar /admin/.
    """
    if sys.version_info < (3, 14):
        return
    try:
        from django.template import context as django_context

        def base_context_copy(self):
            obj = self.__class__.__new__(self.__class__)
            obj.__dict__.update(self.__dict__)
            obj.dicts = self.dicts[:]
            return obj

        def context_copy(self):
            obj = self.__class__.__new__(self.__class__)
            obj.__dict__.update(self.__dict__)
            obj.dicts = self.dicts[:]
            if hasattr(self, 'render_context'):
                obj.render_context = copy.copy(self.render_context)
            return obj

        django_context.BaseContext.__copy__ = base_context_copy
        django_context.Context.__copy__ = context_copy
    except Exception:
        pass


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'
    verbose_name = 'NUAM Plataforma Tributaria'

    def ready(self):
        patch_django_context_copy_for_python_315()
        from . import signals  # noqa: F401

