-- Color y materiales por tipo de prótesis, e índice para el cupo diario de entregas.
-- (Editada a mano: Prisma no puede agregar una columna JSON obligatoria a una tabla con filas.)

-- AlterTable: primero admite NULL, se llena con una lista vacía y después se vuelve obligatoria.
-- Las listas de los tipos base las completa la siembra (npm run db:seed).
ALTER TABLE `tipos_protesis` ADD COLUMN `materiales` JSON NULL,
    ADD COLUMN `requiere_color` BOOLEAN NOT NULL DEFAULT false;
UPDATE `tipos_protesis` SET `materiales` = JSON_ARRAY() WHERE `materiales` IS NULL;
ALTER TABLE `tipos_protesis` MODIFY `materiales` JSON NOT NULL;

-- CreateIndex
CREATE INDEX `pedidos_fecha_entrega_solicitada_idx` ON `pedidos`(`fecha_entrega_solicitada`);
