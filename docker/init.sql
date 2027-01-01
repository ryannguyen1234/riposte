-- Runs once when the Docker volume is first created.
CREATE DATABASE IF NOT EXISTS riposte_test CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
GRANT ALL ON riposte_test.* TO 'riposte'@'%';
