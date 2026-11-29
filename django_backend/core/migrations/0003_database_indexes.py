# Generated migration for composite & B-tree query optimization indexes

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0002_alter_nuamuser_role'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='nuamuser',
            index=models.Index(fields=['role', 'market', 'active'], name='idx_user_role_mkt_act'),
        ),
        migrations.AddIndex(
            model_name='taxqualification',
            index=models.Index(fields=['mercado', 'ejercicio', 'estado'], name='idx_qual_mkt_yr_st'),
        ),
        migrations.AddIndex(
            model_name='taxqualification',
            index=models.Index(fields=['rut_emisor', 'mercado'], name='idx_qual_rut_mkt'),
        ),
        migrations.AddIndex(
            model_name='taxqualification',
            index=models.Index(fields=['-updated_at'], name='idx_qual_updated'),
        ),
        migrations.AddIndex(
            model_name='dj1948batch',
            index=models.Index(fields=['ejercicio', 'estado'], name='idx_dj_yr_st'),
        ),
        migrations.AddIndex(
            model_name='dj1948batch',
            index=models.Index(fields=['-created_at'], name='idx_dj_created'),
        ),
        migrations.AddIndex(
            model_name='auditlog',
            index=models.Index(fields=['module', 'action'], name='idx_audit_mod_act'),
        ),
        migrations.AddIndex(
            model_name='auditlog',
            index=models.Index(fields=['-created_at'], name='idx_audit_created'),
        ),
    ]
