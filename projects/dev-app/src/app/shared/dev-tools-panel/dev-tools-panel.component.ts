import { Component, input, output, signal, ChangeDetectionStrategy } from '@angular/core';

@Component({
  selector: 'app-dev-tools-panel',
  templateUrl: './dev-tools-panel.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dev-tools-panel.component.scss',
})
export class DevToolsPanelComponent {
  theme = input<'light' | 'dark'>('light');
  language = input<string>('en');
  showDataControls = input<boolean>(false);

  themeChange = output<'light' | 'dark'>();
  languageChange = output<string>();
  resetJson = output<void>();
  resetDataJson = output<void>();
  saveDataJson = output<void>();

  readonly isOpen = signal(false);

  toggle(): void {
    this.isOpen.set(!this.isOpen());
  }

  close(): void {
    this.isOpen.set(false);
  }
}
