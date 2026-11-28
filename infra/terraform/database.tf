resource "aws_db_subnet_group" "main" {
  name       = local.name
  subnet_ids = aws_subnet.private[*].id
}

resource "aws_db_instance" "main" {
  identifier                   = local.name
  engine                       = "postgres"
  instance_class               = "db.t4g.micro"
  allocated_storage            = 20
  max_allocated_storage        = 20
  storage_type                 = "gp3"
  storage_encrypted            = true
  db_name                      = "app"
  username                     = var.db_username
  password                     = var.db_password
  port                         = 5432
  db_subnet_group_name         = aws_db_subnet_group.main.name
  vpc_security_group_ids       = [aws_security_group.database.id]
  publicly_accessible          = false
  multi_az                     = false
  backup_retention_period      = var.db_backup_days
  deletion_protection          = var.environment == "prod"
  skip_final_snapshot          = var.environment != "prod"
  apply_immediately            = var.environment != "prod"
  performance_insights_enabled = false
}

