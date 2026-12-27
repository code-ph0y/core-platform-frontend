import { Injectable } from '@angular/core';
import { Observable, map, distinctUntilChanged } from 'rxjs';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import type { ContainerDataSource } from '../../../plugins/containers/container-data-source';

/** Core Platform adapter: data-manager state stays outside the plugin package. */
@Injectable({ providedIn: 'root' })
export class DataManagerContainerSource implements ContainerDataSource {
  constructor(private readonly dataManager: DataManagerFacade) {}

  observe(sourceId: string): Observable<unknown> {
    return this.dataManager.getDataById(sourceId).pipe(
      map(slice => slice?.data ?? undefined),
      distinctUntilChanged()
    );
  }
}
