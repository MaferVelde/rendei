"""Cliente diferido de DynamoDB. Sin inicialización de AWS al importar."""
from functools import cache


@cache
def client():
    import boto3
    from botocore.config import Config

    return boto3.client("dynamodb", config=Config(
        connect_timeout=1, read_timeout=3, retries={"total_max_attempts": 1},
    ))


def key(pk: str, sk: str) -> dict:
    return {"pk": {"S": pk}, "sk": {"S": sk}}


def failed_condition(exc: Exception) -> int | None:
    """Índice de la condición rechazada. No asumir agotamiento ante otros fallos."""
    response = getattr(exc, "response", {})
    code = response.get("Error", {}).get("Code")
    if code == "ConditionalCheckFailedException":
        return 0
    if code == "TransactionCanceledException":
        for index, reason in enumerate(response.get("CancellationReasons", [])):
            if reason.get("Code") == "ConditionalCheckFailed":
                return index
    return None
