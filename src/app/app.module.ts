import { FormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { NgModule, inject, provideAppInitializer } from '@angular/core';
import { ThemeService } from './core/theme/theme.service';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { SharedModule } from './core/shared.module';
import { PageModule } from './page/page.module';
import { CoreModule } from './core.module';

@NgModule({
  declarations: [
    AppComponent,
  ],
  imports: [
    BrowserModule,
    FormsModule,
    AppRoutingModule,
    CoreModule,
    SharedModule,
    PageModule,
  ],
  providers: [
    provideAppInitializer(() => inject(ThemeService).initialize())
  ],
  bootstrap: [AppComponent]
})
export class AppModule {}
