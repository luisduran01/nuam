from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from .models import AuditLog, Dj1948Batch, NuamUser, TaxQualification
from .supabase_client import delete_model_instance, sync_model_instance


@receiver(post_save, sender=NuamUser)
def _sync_nuam_user_on_save(sender, instance, **kwargs):
    sync_model_instance(instance)


@receiver(post_delete, sender=NuamUser)
def _delete_nuam_user_on_delete(sender, instance, **kwargs):
    delete_model_instance(instance)


@receiver(post_save, sender=TaxQualification)
def _sync_qualification_on_save(sender, instance, **kwargs):
    sync_model_instance(instance)


@receiver(post_delete, sender=TaxQualification)
def _delete_qualification_on_delete(sender, instance, **kwargs):
    delete_model_instance(instance)


@receiver(post_save, sender=Dj1948Batch)
def _sync_batch_on_save(sender, instance, **kwargs):
    sync_model_instance(instance)


@receiver(post_delete, sender=Dj1948Batch)
def _delete_batch_on_delete(sender, instance, **kwargs):
    delete_model_instance(instance)
