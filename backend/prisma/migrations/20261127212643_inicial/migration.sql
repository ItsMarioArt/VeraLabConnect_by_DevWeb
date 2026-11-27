-- CreateTable
CREATE TABLE `consultorios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(150) NOT NULL,
    `responsable` VARCHAR(150) NULL,
    `telefono` VARCHAR(30) NULL,
    `email` VARCHAR(190) NULL,
    `direccion` VARCHAR(255) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `consultorios_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `usuarios` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `consultorio_id` INTEGER NULL,
    `rol` ENUM('ADMIN', 'CONSULTORIO') NOT NULL,
    `nombre` VARCHAR(150) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `password_hash` VARCHAR(255) NOT NULL,
    `debe_cambiar_contrasena` BOOLEAN NOT NULL DEFAULT true,
    `intentos_fallidos` INTEGER NOT NULL DEFAULT 0,
    `bloqueado_hasta` DATETIME(3) NULL,
    `ultimo_acceso` DATETIME(3) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `usuarios_email_key`(`email`),
    INDEX `usuarios_consultorio_id_idx`(`consultorio_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sesiones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NOT NULL,
    `token_hash` CHAR(64) NOT NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `ultimo_uso` DATETIME(3) NOT NULL,
    `expira_en` DATETIME(3) NOT NULL,
    `revocada_en` DATETIME(3) NULL,
    `ip` VARCHAR(45) NULL,
    `user_agent` VARCHAR(255) NULL,

    UNIQUE INDEX `sesiones_token_hash_key`(`token_hash`),
    INDEX `sesiones_usuario_id_idx`(`usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tipos_protesis` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(120) NOT NULL,
    `descripcion` VARCHAR(255) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    UNIQUE INDEX `tipos_protesis_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `estados_pedido` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `clave` VARCHAR(30) NOT NULL,
    `nombre` VARCHAR(60) NOT NULL,
    `orden` INTEGER NOT NULL,
    `es_final` BOOLEAN NOT NULL DEFAULT false,

    UNIQUE INDEX `estados_pedido_clave_key`(`clave`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedidos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `consultorio_id` INTEGER NOT NULL,
    `creado_por_id` INTEGER NOT NULL,
    `tipo_protesis_id` INTEGER NOT NULL,
    `estado_id` INTEGER NOT NULL,
    `paciente` VARCHAR(150) NOT NULL,
    `piezas` VARCHAR(100) NULL,
    `color` VARCHAR(50) NULL,
    `material` VARCHAR(100) NULL,
    `indicaciones` TEXT NULL,
    `fecha_entrega_solicitada` DATE NULL,
    `precio_venta` DECIMAL(12, 2) NULL,
    `costo_produccion` DECIMAL(12, 2) NULL,
    `entregado_en` DATETIME(3) NULL,
    `cancelado_en` DATETIME(3) NULL,
    `motivo_cancelacion` VARCHAR(255) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `actualizado_en` DATETIME(3) NOT NULL,

    INDEX `pedidos_consultorio_id_estado_id_idx`(`consultorio_id`, `estado_id`),
    INDEX `pedidos_estado_id_idx`(`estado_id`),
    INDEX `pedidos_creado_en_idx`(`creado_en`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido_historial_estados` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `estado_anterior_id` INTEGER NULL,
    `estado_nuevo_id` INTEGER NOT NULL,
    `usuario_id` INTEGER NOT NULL,
    `comentario` VARCHAR(500) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pedido_historial_estados_pedido_id_creado_en_idx`(`pedido_id`, `creado_en`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pedido_archivos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pedido_id` INTEGER NOT NULL,
    `subido_por_id` INTEGER NOT NULL,
    `nombre_original` VARCHAR(255) NOT NULL,
    `s3_key` VARCHAR(512) NOT NULL,
    `tipo_mime` VARCHAR(100) NOT NULL,
    `tamano_bytes` INTEGER NOT NULL,
    `confirmado_en` DATETIME(3) NULL,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `pedido_archivos_s3_key_key`(`s3_key`),
    INDEX `pedido_archivos_pedido_id_idx`(`pedido_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `categorias_movimiento` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nombre` VARCHAR(120) NOT NULL,
    `tipo` ENUM('INGRESO', 'COSTO_PRODUCCION', 'GASTO') NOT NULL,
    `es_sistema` BOOLEAN NOT NULL DEFAULT false,
    `activo` BOOLEAN NOT NULL DEFAULT true,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `categorias_movimiento_nombre_key`(`nombre`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `movimientos_financieros` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `tipo` ENUM('INGRESO', 'COSTO_PRODUCCION', 'GASTO') NOT NULL,
    `categoria_id` INTEGER NOT NULL,
    `pedido_id` INTEGER NULL,
    `monto` DECIMAL(12, 2) NOT NULL,
    `concepto` VARCHAR(255) NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `registrado_por_id` INTEGER NOT NULL,
    `vigente` BOOLEAN NULL DEFAULT true,
    `anulado_en` DATETIME(3) NULL,
    `anulado_por_id` INTEGER NULL,
    `motivo_anulacion` VARCHAR(255) NULL,
    `reemplaza_a_id` INTEGER NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `movimientos_financieros_reemplaza_a_id_key`(`reemplaza_a_id`),
    INDEX `movimientos_financieros_fecha_idx`(`fecha`),
    INDEX `movimientos_financieros_categoria_id_idx`(`categoria_id`),
    UNIQUE INDEX `movimientos_financieros_pedido_id_tipo_vigente_key`(`pedido_id`, `tipo`, `vigente`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `notificaciones` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NOT NULL,
    `pedido_id` INTEGER NULL,
    `tipo` VARCHAR(50) NOT NULL,
    `mensaje` VARCHAR(255) NOT NULL,
    `leida_en` DATETIME(3) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `notificaciones_usuario_id_leida_en_idx`(`usuario_id`, `leida_en`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `auditoria_eventos` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `usuario_id` INTEGER NULL,
    `accion` VARCHAR(60) NOT NULL,
    `entidad` VARCHAR(60) NULL,
    `entidad_id` INTEGER NULL,
    `detalle` JSON NULL,
    `ip` VARCHAR(45) NULL,
    `creado_en` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `auditoria_eventos_creado_en_idx`(`creado_en`),
    INDEX `auditoria_eventos_entidad_entidad_id_idx`(`entidad`, `entidad_id`),
    INDEX `auditoria_eventos_usuario_id_idx`(`usuario_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_consultorio_id_fkey` FOREIGN KEY (`consultorio_id`) REFERENCES `consultorios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `sesiones` ADD CONSTRAINT `sesiones_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_consultorio_id_fkey` FOREIGN KEY (`consultorio_id`) REFERENCES `consultorios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_creado_por_id_fkey` FOREIGN KEY (`creado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_tipo_protesis_id_fkey` FOREIGN KEY (`tipo_protesis_id`) REFERENCES `tipos_protesis`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_estado_id_fkey` FOREIGN KEY (`estado_id`) REFERENCES `estados_pedido`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_historial_estados` ADD CONSTRAINT `pedido_historial_estados_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_historial_estados` ADD CONSTRAINT `pedido_historial_estados_estado_anterior_id_fkey` FOREIGN KEY (`estado_anterior_id`) REFERENCES `estados_pedido`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_historial_estados` ADD CONSTRAINT `pedido_historial_estados_estado_nuevo_id_fkey` FOREIGN KEY (`estado_nuevo_id`) REFERENCES `estados_pedido`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_historial_estados` ADD CONSTRAINT `pedido_historial_estados_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_archivos` ADD CONSTRAINT `pedido_archivos_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `pedido_archivos` ADD CONSTRAINT `pedido_archivos_subido_por_id_fkey` FOREIGN KEY (`subido_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_financieros_categoria_id_fkey` FOREIGN KEY (`categoria_id`) REFERENCES `categorias_movimiento`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_financieros_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_financieros_registrado_por_id_fkey` FOREIGN KEY (`registrado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_financieros_anulado_por_id_fkey` FOREIGN KEY (`anulado_por_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_financieros_reemplaza_a_id_fkey` FOREIGN KEY (`reemplaza_a_id`) REFERENCES `movimientos_financieros`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notificaciones` ADD CONSTRAINT `notificaciones_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `notificaciones` ADD CONSTRAINT `notificaciones_pedido_id_fkey` FOREIGN KEY (`pedido_id`) REFERENCES `pedidos`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `auditoria_eventos` ADD CONSTRAINT `auditoria_eventos_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Restricciones que Prisma no modela (se agregan a mano).
-- Un ADMIN no pertenece a un consultorio; un usuario CONSULTORIO siempre pertenece a uno.
ALTER TABLE `usuarios` ADD CONSTRAINT `usuarios_rol_consultorio_chk`
  CHECK ((`rol` = 'ADMIN' AND `consultorio_id` IS NULL) OR (`rol` = 'CONSULTORIO' AND `consultorio_id` IS NOT NULL));

ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_precio_venta_chk` CHECK (`precio_venta` IS NULL OR `precio_venta` >= 0);
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_costo_produccion_chk` CHECK (`costo_produccion` IS NULL OR `costo_produccion` >= 0);

ALTER TABLE `pedido_archivos` ADD CONSTRAINT `pedido_archivos_tamano_chk` CHECK (`tamano_bytes` > 0);

ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_monto_chk` CHECK (`monto` > 0);
-- vigente = 1 mientras cuenta; NULL (nunca 0) cuando se anula, y entonces anulado_en es obligatorio.
ALTER TABLE `movimientos_financieros` ADD CONSTRAINT `movimientos_vigente_chk`
  CHECK ((`vigente` = 1 AND `anulado_en` IS NULL) OR (`vigente` IS NULL AND `anulado_en` IS NOT NULL));
