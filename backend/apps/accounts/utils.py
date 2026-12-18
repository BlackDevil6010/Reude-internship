from django.utils import timezone
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken


def revoke_user_tokens(user) -> int:
    """
    Blacklist all outstanding refresh tokens for a user and set tokens_valid_after
    so any previously issued access tokens are immediately rejected.
    """
    user.tokens_valid_after = timezone.now()
    user.save(update_fields=["tokens_valid_after"])
    count = 0
    for token in OutstandingToken.objects.filter(user=user):
        _, created = BlacklistedToken.objects.get_or_create(token=token)
        if created:
            count += 1
    return count
