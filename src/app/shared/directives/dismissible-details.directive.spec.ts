import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DismissibleDetailsDirective } from './dismissible-details.directive';

@Component({
  standalone: true,
  imports: [DismissibleDetailsDirective],
  template: '<details appDismissibleDetails><summary>Actions</summary><button type="button">Action</button></details><button type="button" id="outside">Outside</button>'
})
class DetailsHostComponent {}

describe('DismissibleDetailsDirective', () => {
  let fixture: ComponentFixture<DetailsHostComponent>;
  let details: HTMLDetailsElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DetailsHostComponent] });
    fixture = TestBed.createComponent(DetailsHostComponent);
    fixture.detectChanges();
    details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
  });

  it('closes an action menu when the user clicks outside it', () => {
    details.open = true;
    (fixture.nativeElement.querySelector('#outside') as HTMLButtonElement).click();
    expect(details.open).toBeFalse();
  });

  it('closes even when the outside control stops propagation, while keeping inside clicks open', () => {
    const outside = fixture.nativeElement.querySelector('#outside') as HTMLButtonElement;
    outside.addEventListener('click', event => event.stopPropagation());
    details.open = true;
    details.querySelector('button')?.click();
    expect(details.open).toBeTrue();
    outside.click();
    expect(details.open).toBeFalse();
  });

  it('closes an action menu with Escape without changing its actions', () => {
    details.open = true;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(details.open).toBeFalse();
    expect(details.querySelector('button')?.textContent).toBe('Action');
  });
});
