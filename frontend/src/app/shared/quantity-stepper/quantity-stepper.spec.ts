import { TestBed } from '@angular/core/testing';
import { QuantityStepper } from './quantity-stepper';

describe('QuantityStepper', () => {
  function render(value: number, max: number) {
    const fixture = TestBed.createComponent(QuantityStepper);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('max', max);
    fixture.componentRef.setInput('productName', 'Arc Desk Lamp');
    const changes: number[] = [];
    fixture.componentInstance.valueChange.subscribe((quantity) => changes.push(quantity));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const [decrease, increase] = Array.from(root.querySelectorAll('button'));
    const field = root.querySelector('input')!;
    const type = (text: string) => {
      field.value = text;
      field.dispatchEvent(new Event('change'));
    };
    return { changes, decrease, increase, field, type };
  }

  it('steps up and down by one', () => {
    const { changes, decrease, increase } = render(3, 5);

    increase.click();
    decrease.click();

    expect(changes).toEqual([4, 2]);
  });

  it('cannot go below 1 or above the maximum', () => {
    expect(render(1, 5).decrease.disabled).toBe(true);
    expect(render(5, 5).increase.disabled).toBe(true);
  });

  it('jumps to the maximum when the current value is far above it', () => {
    const { changes, decrease } = render(9, 4);

    decrease.click();

    expect(changes).toEqual([4]);
  });

  it.each([
    { typed: '4', shown: '4', changes: [4] },
    { typed: '50', shown: '5', changes: [5] },
    { typed: '0', shown: '1', changes: [1] },
    { typed: '', shown: '3', changes: [] },
    { typed: 'two', shown: '3', changes: [] },
    { typed: '-1', shown: '3', changes: [] },
  ])('shows $shown after typing "$typed"', (example) => {
    const { changes, field, type } = render(3, 5);

    type(example.typed);

    expect(field.value).toBe(example.shown);
    expect(changes).toEqual(example.changes);
  });
});
