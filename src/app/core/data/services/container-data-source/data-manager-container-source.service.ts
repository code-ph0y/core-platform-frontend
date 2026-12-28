import { Injectable } from '@angular/core';
import { Observable, map, distinctUntilChanged } from 'rxjs';
import { DataManagerFacade } from '../../facades/data-manager/data-manager.facade';
import type { ContainerDataSource, ContainerDataState } from '../../../plugins/containers/container-data-source';

/** Core Platform adapter: data-manager state stays outside the plugin package. */
@Injectable({ providedIn: 'root' })
export class DataManagerContainerSource implements ContainerDataSource {
  constructor(private readonly dataManager: DataManagerFacade) {}

  observeState(sourceId: string): Observable<ContainerDataState> {
    return this.dataManager.getDataById(sourceId).pipe(
      map((slice): ContainerDataState => slice?.error ? { status: 'error' }
        : slice?.loading ? { status: 'loading' }
        : slice?.data == null ? { status: 'unavailable' }
        : { status: 'ready', data: slice.data }),
      distinctUntilChanged((a, b) => a.status === b.status &&
        (a.status !== 'ready' || (b.status === 'ready' && a.data === b.data)))
    );
  }

  observe(sourceId: string): Observable<unknown> {
    return this.dataManager.getDataById(sourceId).pipe(
      map(slice => slice?.data ?? undefined),
      distinctUntilChanged()
    );
  }
}
