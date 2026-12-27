import {
  Component,
  OnDestroy,
  OnInit,
  ViewChild,
  ViewContainerRef
} from '@angular/core';

import { Store } from '@ngrx/store';
import { AppState } from '../core/data/facades/index.facade';
import { takeUntil } from 'rxjs/operators';
import { Subject } from 'rxjs';

import { ContainerRenderer } from '../core/plugins/containers/container-renderer';

import {
  selectPageDefinition
} from '../core/data/facades/container-manager/selectors/container-manager.selectors';

@Component({
  selector: 'app-page',
  templateUrl: './page.component.html',
  standalone: false
})
export class PageComponent implements OnInit, OnDestroy {
  @ViewChild('container', {
    read: ViewContainerRef,
    static: true
  })
  entry!: ViewContainerRef;

  private readonly destroy$ = new Subject<void>();
  private renderVersion = 0;

  constructor(
    private store: Store<AppState>,
    private renderer: ContainerRenderer
  ) {}

  ngOnInit(): void {
    this.store
      .select(selectPageDefinition)
      .pipe(takeUntil(this.destroy$))
      .subscribe(async schema => {
        const version = ++this.renderVersion;

        // Always remove the previous page, including
        // when the page definition becomes null.
        this.entry.clear();

        if (!schema || schema.container !== 'page') {
          return;
        }

        await this.renderer.createChildren(schema.children, this.entry, schema.data,
          () => version === this.renderVersion);
      });
  }

  ngOnDestroy(): void {
    ++this.renderVersion;

    this.destroy$.next();
    this.destroy$.complete();
  }
}
