import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    localStorage.clear();
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient()],
    }).compileComponents();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('creates the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('renders the idle console with its technical facts', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.idle-line')?.textContent).toContain('Drop a file');
    expect(compiled.querySelector('.foot')?.textContent).toContain('sha-256');
    expect(compiled.querySelector('.foot')?.textContent).toContain('redis');
  });

  it('offers a file picker in the idle state', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('button.action.accent')?.textContent).toContain('Select a file');
    expect(compiled.querySelector('input[type="file"]')).toBeTruthy();
  });
});
