-- AlterTable
ALTER TABLE `pedidos` ADD COLUMN `arcada_total` ENUM('SUPERIOR', 'INFERIOR', 'AMBAS') NULL;

-- Una prótesis total no lleva piezas: no pueden tener valor las dos columnas a la vez.
ALTER TABLE `pedidos` ADD CONSTRAINT `pedidos_total_sin_piezas_chk` CHECK (`arcada_total` IS NULL OR `piezas` IS NULL);
