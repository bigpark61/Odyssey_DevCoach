
import os

import boto3
from botocore.config import Config
from dotenv import load_dotenv

load_dotenv()

BUCKET_NAME = os.environ["STORAGE_BUCKET"]

s3 = boto3.client(
    "s3",
    endpoint_url=os.environ["NEON_STORAGE_ENDPOINT"],
    aws_access_key_id=os.environ["NEON_STORAGE_ACCESS_KEY_ID"],
    aws_secret_access_key=os.environ["NEON_STORAGE_SECRET_ACCESS_KEY"],
    region_name=os.environ["NEON_STORAGE_REGION"],
    config=Config(
        signature_version="s3v4",
        s3={"addressing_style": "path"},
    ),
)


def upload_file(file_path, object_key):
    s3.upload_file(
        file_path,
        BUCKET_NAME,
        object_key,
    )
    return object_key


def download_file(object_key, local_path):
    s3.download_file(
        BUCKET_NAME,
        object_key,
        local_path,
    )


def get_download_url(object_key, expires=300):
    return s3.generate_presigned_url(
        "get_object",
        Params={
            "Bucket": BUCKET_NAME,
            "Key": object_key,
        },
        ExpiresIn=expires,
    )


def list_files(prefix=""):
    response = s3.list_objects_v2(
        Bucket=BUCKET_NAME,
        Prefix=prefix,
    )
    return response.get("Contents", [])


def delete_file(object_key):
    s3.delete_object(
        Bucket=BUCKET_NAME,
        Key=object_key,
    )
