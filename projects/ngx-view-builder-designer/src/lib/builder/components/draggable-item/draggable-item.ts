import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import { NvbIcon, UiTranslatePipe } from '@ngxviewbuilder/runtime';

@Component({
  selector: 'draggable-item',
  imports: [NvbIcon, UiTranslatePipe],
  templateUrl: './draggable-item.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './draggable-item.scss',
})
export class DraggableItem {
  icon = input<string>('frame_exclamation');

  iconSvg = input<string | null>(null);

  iconSize = input<string>('22');

  text = input<string>();

  testId = input<string | null>(null);

  /** `row` is a list row, `tile` is a grid tile: icon on top, label underneath. */
  variant = input<'row' | 'tile'>('row');
}
