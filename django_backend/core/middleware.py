from .bootstrap import ensure_database_ready, is_db_ready


class EnsureDatabaseReadyMiddleware:
    """Garantiza que las migraciones y cuentas iniciales existan antes de procesar auth/admin."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if not is_db_ready():
            ensure_database_ready()
        return self.get_response(request)
