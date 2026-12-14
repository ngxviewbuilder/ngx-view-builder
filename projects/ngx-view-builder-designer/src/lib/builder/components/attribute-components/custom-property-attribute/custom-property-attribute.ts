import {
  Component,
  ComponentRef,
  OnDestroy,
  OnInit,
  ViewContainerRef,
  effect,
  inject,
  input,
  output,
  untracked,
  ChangeDetectionStrategy,
} from '@angular/core';
import { PropertyModel } from '@ngxviewbuilder/runtime';
import { Subscription } from 'rxjs';

@Component({
  selector: 'custom-property-attribute',
  changeDetection: ChangeDetectionStrategy.Eager,
  template: '',
})
export class CustomPropertyAttribute implements OnInit, OnDestroy {
  property = input<PropertyModel>();
  propertyKey = input<string>('');
  onValueChange = output<PropertyModel>();

  private vcr = inject(ViewContainerRef);
  private componentRef: ComponentRef<unknown> | null = null;
  private subscription: Subscription | null = null;

  constructor() {
    // The host's editor component is created once, but the sidebar reuses this
    // instance across elements of the same type. Push the swapped-in property
    // through, or the custom editor stays bound to the previous element.
    effect(() => {
      const property = this.property();
      const propertyKey = this.propertyKey();

      untracked(() => {
        if (!this.componentRef || !property) {
          return;
        }

        this.componentRef.setInput('property', property);
        this.componentRef.setInput('propertyKey', propertyKey);
      });
    });
  }

  ngOnInit(): void {
    const comp = this.property()?.component;
    if (!comp) {
      return;
    }

    this.componentRef = this.vcr.createComponent(comp);
    this.componentRef.setInput('property', this.property());
    this.componentRef.setInput('propertyKey', this.propertyKey());

    const instance = this.componentRef.instance as Record<string, unknown>;
    const outputRef = instance['onValueChange'] as
      | { subscribe?: (fn: (v: PropertyModel) => void) => Subscription }
      | undefined;
    if (outputRef?.subscribe) {
      this.subscription = outputRef.subscribe((value: PropertyModel) => {
        this.onValueChange.emit(value);
      });
    }
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
    this.componentRef?.destroy();
  }
}
