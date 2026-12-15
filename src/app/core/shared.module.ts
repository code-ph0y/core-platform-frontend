import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterLinkWithHref } from '@angular/router';

import { NgbModule } from '@ng-bootstrap/ng-bootstrap';
import { NgxSpinnerModule } from 'ngx-spinner';

import { NODE_PROVIDERS } from './plugins/nodes/node-providers';

@NgModule({
  declarations: [
  ],
  imports: [
    CommonModule,
    NgbModule,
    NgxSpinnerModule,
    RouterLink,
    RouterLinkWithHref
  ],
  providers: [...NODE_PROVIDERS],
  exports: [
  ]
})
export class SharedModule {}
