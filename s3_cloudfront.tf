resource "random_id" "dam_bucket" {
  byte_length = 4
}

locals {
  dam_bucket = var.dam_bucket_suffix != "" ? "${local.name_prefix}-dam-${var.dam_bucket_suffix}" : "${local.name_prefix}-dam-${random_id.dam_bucket.hex}"
}

resource "aws_s3_bucket" "dam" {
  bucket = local.dam_bucket

  tags = merge(local.tags, { Name = "${local.name_prefix}-dam", Purpose = "zero-custody-assets" })
}

resource "aws_s3_bucket_public_access_block" "dam" {
  bucket = aws_s3_bucket.dam.id

  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_server_side_encryption_configuration" "dam" {
  bucket = aws_s3_bucket.dam.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_versioning" "dam" {
  bucket = aws_s3_bucket.dam.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_cloudfront_origin_access_control" "dam" {
  name                              = "${local.name_prefix}-dam-oac"
  description                       = "OAC for MergeTasks DAM bucket"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

data "aws_iam_policy_document" "dam_bucket_policy" {
  statement {
    sid    = "AllowCloudFrontRead"
    effect = "Allow"
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.dam.arn}/*"]
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.dam.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "dam" {
  bucket = aws_s3_bucket.dam.id
  policy = data.aws_iam_policy_document.dam_bucket_policy.json

  depends_on = [aws_cloudfront_distribution.dam]
}

# NOTE: S3 policy references distribution ARN → create distribution first without policy, then attach.
# Terraform handles dependency via depends_on on bucket_policy; CloudFront needs bucket to exist.
# Circular: OAC distribution references bucket, bucket policy references distribution.
# Standard pattern: use depends_on [aws_cloudfront_distribution.dam] on bucket_policy only.

resource "aws_cloudfront_distribution" "dam" {
  enabled         = true
  is_ipv6_enabled = true
  comment         = "${local.name_prefix} DAM"
  price_class     = var.cloudfront_price_class

  origin {
    domain_name              = aws_s3_bucket.dam.bucket_regional_domain_name
    origin_id                = "s3-dam"
    origin_access_control_id = aws_cloudfront_origin_access_control.dam.id
  }

  default_cache_behavior {
    allowed_methods  = ["GET", "HEAD", "OPTIONS"]
    cached_methods   = ["GET", "HEAD"]
    target_origin_id = "s3-dam"

    forwarded_values {
      query_string = false
      headers      = ["Origin", "Access-Control-Request-Headers", "Access-Control-Request-Method"]

      cookies {
        forward = "none"
      }
    }

    viewer_protocol_policy = "redirect-to-https"
    compress               = true
    min_ttl                = 0
    default_ttl            = 3600
    max_ttl                = 86400
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    cloudfront_default_certificate = true
  }

  tags = local.tags
}
