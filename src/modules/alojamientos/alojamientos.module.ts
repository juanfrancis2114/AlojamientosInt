import {EstanciasService} from './estancias.service';
import {EstanciasController} from './estancias.controller';
import { GalleryController } from './gallery.controller';
import { Module } from '@nestjs/common';
import { AlojamientosService } from './alojamientos.service';
import { AlojamientosController } from './alojamientos.controller';
import { Database } from './database';
import { JwtAuth } from './jwt-auth';
import { ErpController } from './erp.controller';
import { ErpService } from './erp.service';
import { CanonicalService } from './canonical.service';
@Module({ controllers: [AlojamientosController, ErpController, EstanciasController,GalleryController], providers: [Database, JwtAuth, AlojamientosService, ErpService, EstanciasService,CanonicalService] })
export class AlojamientosModule {}
