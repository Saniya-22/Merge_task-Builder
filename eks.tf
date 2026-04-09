locals {
  eks_fargate_profiles = merge(
    {
      kube_system = {
        name = "${local.name_prefix}-fp-kube-system"
        selectors = [
          { namespace = "kube-system" }
        ]
      }
    },
    var.enable_mergetasks_fargate_profile ? {
      mergetasks = {
        name = "${local.name_prefix}-fp-mergetasks"
        selectors = [
          { namespace = var.k8s_namespace }
        ]
      }
    } : {}
  )
}

module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "~> 20.31"

  cluster_name    = local.cluster_name
  cluster_version = var.eks_cluster_version

  cluster_endpoint_public_access  = true
  cluster_endpoint_private_access = true

  enable_cluster_creator_admin_permissions = true
  enable_irsa                              = true

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  cluster_addons = {
    coredns = {
      configuration_values = jsonencode({
        computeType = "Fargate"
      })
    }
    kube-proxy = {}
    vpc-cni = {
      most_recent = true
    }
  }

  fargate_profiles = local.eks_fargate_profiles

  # Control plane logs → CloudWatch (see also observability.tf for app log groups)
  cluster_enabled_log_types = ["api", "audit", "authenticator", "controllerManager", "scheduler"]

  tags = local.tags
}
