import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { App } from './App';
import { parseFile } from './machine';

const machine = '# 0 1\n00 # 0 00 1 + 00 1 +\n';

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('imports a user table, runs two transitions, highlights the edge and undoes', async () => {
  const user = userEvent.setup();
  render(<App />);
  expect(screen.getByLabelText('Stany')).toHaveProperty('value', '0 1 2 8');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Krok' }).disabled).toBe(true);
  const input = screen.getByLabelText('Plik maszyny');
  const file = new File([machine], 'wlasny.mt', { type: 'text/plain' });
  Object.defineProperty(file, 'text', { value: async () => machine });
  await user.upload(input, file);
  await screen.findByText(/Wczytano wlasny.mt/);
  fireEvent.change(screen.getByLabelText('Tekst na taśmie'), { target: { value: '0' } });
  await user.click(screen.getByRole('button', { name: 'Zastosuj konfigurację' }));
  const step = screen.getByRole('button', { name: 'Krok' });
  await user.click(step);
  expect(screen.getByText(/Krok 1 · stan 0 · głowica 1/)).toBeTruthy();
  expect(document.querySelector('.graphpane .on-edge')?.textContent).toContain('0/1,R');
  expect(document.querySelector('.currenttape .head')?.getAttribute('title')).toBe('Głowica, pozycja 1');
  await user.click(step);
  expect(screen.getByText(/Reguła kazała się zatrzymać/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Cofnij' }));
  expect(screen.getByText(/Krok 1 · stan 0 · głowica 1/)).toBeTruthy();
  expect(within(screen.getByRole('table', { name: 'Historia konfiguracji' })).getAllByRole('row')).toHaveLength(3);
});

it('exports readable .mt rather than JSON and restores the imported table', async () => {
  const user = userEvent.setup();
  const firstRender = render(<App />);
  const file = new File([machine], 'wlasny.mt', { type: 'text/plain' });
  Object.defineProperty(file, 'text', { value: async () => machine });
  await user.upload(screen.getByLabelText('Plik maszyny'), file);
  await screen.findByText(/Wczytano wlasny.mt/);
  firstRender.unmount();
  render(<App />);
  expect(screen.getByText('Przywrócono ostatnią konfigurację.')).toBeTruthy();

  const made = vi.fn((_blob: Blob) => 'blob:turing-test');
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: made, revokeObjectURL: vi.fn() }));
  const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('maszyna-turinga.mt');
  });
  await user.click(screen.getByRole('button', { name: 'Zapisz .mt' }));
  expect(link).toHaveBeenCalledOnce();
  const blob = made.mock.calls[0][0];
  const text = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsText(blob);
  });
  expect(parseFile(text, 'maszyna-turinga.mt').rules).toEqual(parseFile(machine).rules);
});

it('rebuilds the spatial diagram from edits in the characteristic table', async () => {
  const user = userEvent.setup();
  render(<App />);
  const diagram = screen.getByRole('region', { name: 'Diagram stanów ASCII' });
  const set = (name: string, value: string) =>
    fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } });
  set('Końcowe', '8');
  set('Reguła 0 / 0', '1 1 R');
  set('Reguła 0 / 1', '2 1 L');
  set('Reguła 1 / 0', '0 1 L');
  set('Reguła 1 / 1', '1 1 R');
  set('Reguła 2 / 0', '1 1 L');
  set('Reguła 2 / 1', '8 1 R');
  const apply = screen.getByRole('button', { name: 'Zastosuj konfigurację' });
  await user.click(apply);
  expect(diagram.textContent).toMatch(/\(2\)-+\[1\/1,R\]-+>\(\(8\)\)/u);
  const oldDiagram = diagram.textContent;
  set('Reguła 2 / 1', '8 0 R');
  await user.click(apply);
  expect(diagram.textContent).not.toBe(oldDiagram);
  expect(diagram.textContent).toMatch(/\(2\)-+\[1\/0,R\]-+>\(\(8\)\)/u);
});

it('switches languages without losing edits and moves the instructions to Help', async () => {
  const user = userEvent.setup();
  const view = render(<App />);
  const flags = screen.getByRole('group', { name: 'Język' });
  expect(within(flags).getByRole('button', { name: 'Polski' }).textContent).toBe('🇵🇱');
  const english = within(flags).getByRole('button', { name: 'English' });
  expect(english.textContent).toBe('🇬🇧');
  fireEvent.change(screen.getByLabelText('Tekst na taśmie'), { target: { value: '01' } });
  await user.click(english);
  expect(document.documentElement.lang).toBe('en');
  expect(document.title).toBe('Turing machine simulator');
  const simulator = screen.getByRole('tabpanel', { name: 'Simulator' });
  expect(within(simulator).getByLabelText('Tape input')).toHaveProperty('value', '01');
  expect(within(simulator).queryByText(/Separate state names with spaces/)).toBeNull();

  const activeTab = screen.getByRole('tab', { name: 'Simulator' });
  activeTab.focus();
  await user.keyboard('{ArrowRight}');
  expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Help' }));
  const help = screen.getByRole('tabpanel', { name: 'Help' });
  expect(within(help).getByText(/Separate state names with spaces/)).toBeTruthy();
  expect(within(help).getByText('q1 0 R')).toBeTruthy();
  expect(screen.queryByRole('tabpanel', { name: 'Simulator' })).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Polski' }));
  const pomoc = screen.getByRole('tabpanel', { name: 'Pomoc' });
  expect(within(pomoc).getByText(/Nazwy stanów oddziel spacjami/)).toBeTruthy();
  await user.click(screen.getByRole('tab', { name: 'Symulator' }));
  expect(screen.getByLabelText('Tekst na taśmie')).toHaveProperty('value', '01');

  await user.click(screen.getByRole('button', { name: 'English' }));
  view.unmount();
  render(<App />);
  expect(screen.getByRole('tab', { name: 'Help' })).toBeTruthy();
});

it('translates an existing validation message and halt reason on language switch', async () => {
  const user = userEvent.setup();
  render(<App />);
  fireEvent.change(screen.getByLabelText('Długość'), { target: { value: '0' } });
  await user.click(screen.getByRole('button', { name: 'Zastosuj konfigurację' }));
  expect(screen.getByRole('alert').textContent).toContain('Długość taśmy');
  await user.click(screen.getByRole('button', { name: 'English' }));
  expect(screen.getByRole('alert').textContent).toContain('Tape length');
  fireEvent.change(screen.getByLabelText('Length'), { target: { value: '101' } });
  fireEvent.change(screen.getByLabelText('Rule 0 / #'), { target: { value: '0 # Z' } });
  await user.click(screen.getByRole('button', { name: 'Apply configuration' }));
  await user.click(screen.getByRole('button', { name: 'Step' }));
  expect(screen.getByText(/The rule stopped the machine/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Polski' }));
  expect(screen.getByText(/Reguła kazała się zatrzymać/)).toBeTruthy();
});
