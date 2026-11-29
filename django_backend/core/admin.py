from django import forms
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

    def clean_email(self):
        email = (self.cleaned_data.get('email') or '').strip().lower()
        if not email:
            raise forms.ValidationError('El correo institucional es obligatorio.')
        if NuamUser.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError('Ya existe un usuario con este correo institucional.')
        return email

    def save(self, commit=True):
        user = super().save(commit=False)
        normalized_email = (user.email or '').strip().lower()
        user.email = normalized_email
        user.username = normalized_email[:150]
        user.is_active = bool(user.active)
        if user.role == 'admin':
            user.is_staff = True
            user.is_superuser = True
        if commit:
            user.save()
        return user


class NuamUserChangeForm(UserChangeForm):
    class Meta(UserChangeForm.Meta):
        model = NuamUser
        fields = '__all__'

    def clean_email(self):
        email = (self.cleaned_data.get('email') or '').strip().lower()
        if not email:
            raise forms.ValidationError('El correo institucional es obligatorio.')
        qs = NuamUser.objects.filter(email__iexact=email)
        if self.instance and self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError('Ya existe otro usuario con este correo institucional.')
        return email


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
                'fields': ('email', 'full_name', 'role', 'market', 'active', 'password1', 'password2'),
                'description': 'Ingrese los datos para crear un usuario administrador, cliente, operador o consultor.',
            },
        ),
    )

    def save_model(self, request, obj, form, change):
        if obj.email:
            normalized_email = obj.email.strip().lower()
            obj.email = normalized_email
            obj.username = normalized_email[:150]
        if obj.role == 'admin':
            obj.is_staff = True
            if not change:
                obj.is_superuser = True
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
