import { inject, Injectable, Injector } from '@angular/core';
import { ExpressionService } from '../services/expression.service';
import { NgxViewBuilderApiService } from '../services/ngx-view-builder-api.service';
import { NgxViewBuilderHeadlessService } from '../services/ngx-view-builder-headless.service';
import { StructureService } from '../services/structure.service';
import { ValidatorService } from '../services/validator.service';

export interface IForgeInitializerOptions {
  preloadRuntimeServices?: boolean;

  exposeHeadlessValidationApi?: boolean;

  headlessValidationApiKey?: string;
}

@Injectable({ providedIn: 'root' })
export class ForgeInitializerService {
  private injector = inject(Injector);

  private runtimeServicesPreloaded = false;

  load(options?: IForgeInitializerOptions): void {
    if (options?.preloadRuntimeServices) {
      this.preloadRuntimeServices();
    }
    if (options?.exposeHeadlessValidationApi) {
      this.injector.get(NgxViewBuilderHeadlessService).registerGlobalApi({
        globalKey: options.headlessValidationApiKey,
        replaceExisting: true,
      });
    }
  }

  private preloadRuntimeServices(): void {
    if (this.runtimeServicesPreloaded) {
      return;
    }
    this.injector.get(StructureService);
    this.injector.get(ExpressionService);
    this.injector.get(ValidatorService);
    this.injector.get(NgxViewBuilderApiService);
    this.runtimeServicesPreloaded = true;
  }
}
