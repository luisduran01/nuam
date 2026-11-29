from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.forms import UserCreationForm, UserChangeForm
from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification


admin.site.site_header = 'NUAM | Administración Central'
admin.site.site_title = 'NUAM Portal Administrativo'
admin.site.index_title = 'Panel de Control y Gestión Institucional'


class NuamUserCreationForm(UserCreationForm):
    class Meta(UserCreationForm.Meta):
        model = NuamUser
        fields = ('email', 'full_name', 'role', 'market', 'active')

    def save(self, commit=True):
        user = super().save(commit=False)
        user.username = user.email
        if user.role == 'admin':
            user.is_staff = True
        if commit:
            user.save()
        return user


class NuamUserChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = NuamUser
        fields = '__all__'


@admin.register(NuamUser)
class NuamUserAdmin(UserAdmin):
    add_form = NuamUserCreationForm
    form = NuamUserChangeForm
    model = NuamUser
    list_display = ('email', 'full_name', 'role', 'market', 'active', 'is_staff', 'last_login_at')
    list_filter = ('role', 'market', 'active', 'is_staff')
    search_fields = ('email', 'full_name')
    ordering = ('email',)

    readonly_fields = ('last_login', 'date_joined', 'last_login_at')

    fieldsets = (
        ('Identificación', {'fields': ('email', 'password', 'full_name')}),
        ('Rol y Mercado', {'fields': ('role', 'market', 'active')}),
        ('Permisos de Django', {'fields': ('is_staff', 'is_superuser', 'groups', 'user_permissions')}),
        ('Fechas', {'fields': ('last_login', 'date_joined', 'last_login_at')}),
    )

    add_fieldsets = (
        (
            'Crear Usuario o Administrador',
            {
                'classes': ('wide',),
                'fields': ('email', 'full_name', 'role', 'market', 'password1', 'password2'),
                'description': 'Ingrese los datos para crear un usuario administrador, cliente, operador o consultor.',
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        if obj.email:
            obj.username = obj.email.lower()
        if obj.role == 'admin':
            obj.is_staff = True
        obj.is_active = bool(obj.active)
        super().save_model(request, obj, form, change)


@admin.register(TaxQualification)
class TaxQualificationAdmin(admin.ModelAdmin):
    list_display = ('emisor', 'rut_emisor', 'mercado', 'ejercicio', 'monto_bruto', 'estado')
    list_filter = ('mercado', 'ejercicio', 'estado')
    search_fields = ('emisor', 'rut_emisor')


@admin.register(Dj1948Batch)
class Dj1948BatchAdmin(admin.ModelAdmin):
    list_display = ('display_id', 'file_name', 'ejercicio', 'processed_count', 'estado', 'created_at')
    list_filter = ('ejercicio', 'estado')


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ('action', 'module', 'user_name', 'ip_address', 'hash_code', 'created_at')
    list_filter = ('action', 'module')
