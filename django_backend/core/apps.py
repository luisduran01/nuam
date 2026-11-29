from django.apps import AppConfig
import copy


def patch_django_context_copy_for_python_315():
    """
    En Python 3.15, copy(super()) o super().__copy__() arroja:
    AttributeError: 'super' object has no attribute 'dicts' and no __dict__ for setting new attributes
    Se parchea BaseContext.__copy__ y Context.__copy__ para que funcione en cualquier versión de Python.
    """
    try:
        from django.template import context as django_context
        
        orig_base_copy = getattr(django_context.BaseContext, '__copy__', None)
        
        def base_context_copy(self):
            obj = self.__class__.__new__(self.__class__)
            obj.dicts = self.dicts[:]
            return obj

        django_context.BaseContext.__copy__ = base_context_copy

        def context_copy(self):
            obj = self.__class__.__new__(self.__class__)
            obj.dicts = self.dicts[:]
            obj.render_context = copy.copy(self.render_context)
            obj.template = getattr(self, 'template', None)
            if hasattr(self, 'autoescape'):
                obj.autoescape = self.autoescape
            if hasattr(self, 'use_l10n'):
                obj.use_l10n = self.use_l10n
            if hasattr(self, 'use_tz'):
                obj.use_tz = self.use_tz
            if hasattr(self, 'template_name'):
                obj.template_name = self.template_name
            return obj

        django_context.Context.__copy__ = context_copy
    except Exception:
        pass


class CoreConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'core'
    verbose_name = 'NUAM Plataforma Tributaria'

    def ready(self):
        patch_django_context_copy_for_python_315()
