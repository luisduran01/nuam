from rest_framework import serializers
from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification


ROLE_PERMISSIONS = {
    'admin': {
        'viewDashboard': True,
        'createQualification': True,
        'editQualification': True,
        'deleteQualification': True,
        'uploadDj1948': True,
        'presentDj1948': True,
        'exportReports': True,
        'manageUsers': True,
    },
    'operador': {
        'viewDashboard': True,
        'createQualification': True,
        'editQualification': True,
        'deleteQualification': False,
        'uploadDj1948': True,
        'presentDj1948': True,
        'exportReports': True,
        'manageUsers': False,
    },
    'consultor': {
        'viewDashboard': True,
        'createQualification': False,
        'editQualification': False,
        'deleteQualification': False,
        'uploadDj1948': False,
        'presentDj1948': False,
        'exportReports': True,
        'manageUsers': False,
    },
    'cliente': {
        'viewDashboard': True,
        'createQualification': False,
        'editQualification': False,
        'deleteQualification': False,
        'uploadDj1948': False,
        'presentDj1948': False,
        'exportReports': False,
        'manageUsers': False,
    },
}


class NuamUserSerializer(serializers.ModelSerializer):
    fullName = serializers.CharField(source='full_name')
    lastLoginAt = serializers.DateTimeField(source='last_login_at', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    password = serializers.CharField(write_only=True, required=False, allow_blank=True)

    class Meta:
        model = NuamUser
        fields = [
            'id',
            'email',
            'fullName',
            'role',
            'market',
            'active',
            'lastLoginAt',
            'createdAt',
            'password',
        ]
        read_only_fields = ['id', 'lastLoginAt', 'createdAt']

    def validate_email(self, value):
        normalized = (value or '').strip().lower()
        if not normalized:
            raise serializers.ValidationError('El correo institucional es obligatorio.')
        qs = NuamUser.objects.filter(email__iexact=normalized)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError('Ya existe un usuario con este correo institucional.')
        return normalized

    def create(self, validated_data):
        password = (validated_data.pop('password', None) or '').strip() or 'nuam2026!'
        role = validated_data.get('role', 'consultor')
        active = bool(validated_data.get('active', True))
        validated_data['active'] = active
        validated_data['is_active'] = active
        if role == 'admin':
            validated_data.setdefault('is_staff', True)
            validated_data.setdefault('is_superuser', True)
        user = NuamUser.objects.create_user(password=password, **validated_data)
        return user

    def update(self, instance, validated_data):
        password = (validated_data.pop('password', None) or '').strip()
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        if 'email' in validated_data and instance.email:
            normalized = instance.email.strip().lower()
            instance.email = normalized
            instance.username = normalized[:150]
        if 'active' in validated_data:
            instance.is_active = bool(instance.active)
        if 'role' in validated_data:
            is_admin = instance.role == 'admin'
            instance.is_staff = is_admin
            instance.is_superuser = is_admin
        if password:
            instance.set_password(password)
        instance.save()
        return instance


class TaxQualificationSerializer(serializers.ModelSerializer):
    rutEmisor = serializers.CharField(source='rut_emisor')
    tipoRenta = serializers.CharField(source='tipo_renta')
    montoBruto = serializers.FloatField(source='monto_bruto')
    factor8 = serializers.FloatField(source='factor_8')
    factor10 = serializers.FloatField(source='factor_10')
    factor15 = serializers.FloatField(source='factor_15')
    ownerId = serializers.SerializerMethodField()
    createdByName = serializers.CharField(source='created_by_name', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    updatedAt = serializers.DateTimeField(source='updated_at', read_only=True)

    class Meta:
        model = TaxQualification
        fields = [
            'id',
            'emisor',
            'rutEmisor',
            'mercado',
            'ejercicio',
            'tipoRenta',
            'montoBruto',
            'factor8',
            'factor10',
            'factor15',
            'estado',
            'ownerId',
            'createdByName',
            'createdAt',
            'updatedAt',
        ]
        read_only_fields = ['id', 'ownerId', 'createdByName', 'createdAt', 'updatedAt']

    def get_ownerId(self, obj):
        return str(obj.owner_id) if obj.owner_id else ''


class Dj1948BatchSerializer(serializers.ModelSerializer):
    displayId = serializers.IntegerField(source='display_id', read_only=True)
    fileName = serializers.CharField(source='file_name')
    processType = serializers.CharField(source='process_type')
    processedCount = serializers.IntegerField(source='processed_count')
    successCount = serializers.IntegerField(source='success_count')
    errorCount = serializers.IntegerField(source='error_count')
    ownerId = serializers.SerializerMethodField()
    uploadedByName = serializers.CharField(source='uploaded_by_name', read_only=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = Dj1948Batch
        fields = [
            'id',
            'displayId',
            'fileName',
            'ejercicio',
            'processType',
            'processedCount',
            'successCount',
            'errorCount',
            'estado',
            'ownerId',
            'uploadedByName',
            'createdAt',
        ]

    def get_ownerId(self, obj):
        return str(obj.owner_id) if obj.owner_id else ''


class AuditLogSerializer(serializers.ModelSerializer):
    userName = serializers.CharField(source='user_name')
    userId = serializers.CharField(source='user_id')
    ipAddress = serializers.CharField(source='ip_address')
    hashCode = serializers.CharField(source='hash_code')
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)

    class Meta:
        model = AuditLog
        fields = [
            'id',
            'action',
            'module',
            'userName',
            'userId',
            'ipAddress',
            'hashCode',
            'detail',
            'createdAt',
        ]
