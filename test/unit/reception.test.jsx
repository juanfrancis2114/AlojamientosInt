// @vitest-environment jsdom
import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import ReceptionDialog from '../../frontend/src/erp/ReceptionDialog';
HTMLDialogElement.prototype.showModal = function () { this.open = true; };
HTMLDialogElement.prototype.close = function () { this.open = false; };
const mocks = vi.hoisted(() => ({ api: vi.fn(), refresh: vi.fn(), notify: vi.fn() }));
vi.mock('../../frontend/src/api', () => ({ api: mocks.api }));
vi.mock('../../frontend/src/context', () => ({ useBooking: () => mocks }));
afterEach(cleanup);
const order = { order_id: 'test-order', locator: 'BK-HOTEL-TEST', checkin: '2026-11-12', checkout: '2026-11-14', total_price: '119.00', customer_details: { documento: '1712345678' }, accommodation_details: { id: 'HTL-TEST', nombre: 'Casa Prueba' }, rooms: [{ number: '101' }], canonical: { ocupantes: { adultos: 2 }, huespedTitular: { nombreCompleto: 'Titular Real', tipoDocumento: 'CEDULA' } } };
it('muestra documento y habitacion reales y exige verificacion fisica', () => {
  render(<ReceptionDialog selected={{ order, action: 'checkin' }} onClose={vi.fn()} />);
  expect(screen.getByLabelText('Cédula')).toHaveValue('1712345678');
  expect(screen.getByText('101')).toBeVisible();
  const submit = screen.getByRole('button', { name: 'Confirmar llegada y notificar a Booking' });
  expect(submit).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox'));
  expect(submit).toBeEnabled();
  fireEvent.change(screen.getByLabelText(/Huéspedes presentes/), { target: { value: '3e' } });
  expect(screen.getByLabelText(/Huéspedes presentes/)).toHaveValue('3');
  expect(submit).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Consultar otra habitación' })).toBeVisible();
});
it('no permite confirmar una llegada sin documento registrado', () => {
  render(<ReceptionDialog selected={{ order: { ...order, customer_details: {} }, action: 'checkin' }} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('checkbox'));
  expect(screen.getByRole('button', { name: 'Confirmar llegada y notificar a Booking' })).toBeDisabled();
});
it('checkout calcula consumos exactamente y envia llaves, metodo y observaciones', async () => {
  mocks.api.mockResolvedValue({ consumosAdicionales: '2.50' });
  const close=vi.fn();
  render(<ReceptionDialog selected={{ order, action: 'checkout' }} onClose={close} />);
  fireEvent.click(screen.getByRole('button', { name: '+ Agregar consumo' }));
  fireEvent.change(screen.getByLabelText('Producto'), { target: { value: 'Agua' } });
  fireEvent.change(screen.getByLabelText('Cantidad'), { target: { value: '2' } });
  fireEvent.change(screen.getByLabelText('Precio unitario'), { target: { value: '1,25' } });
  fireEvent.change(screen.getByLabelText(/Observaciones de salida/), { target: { value: 'Acceso devuelto' } });
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.submit(document.getElementById('reception-form'));
  await waitFor(() => expect(close).toHaveBeenCalled());
  expect(mocks.api).toHaveBeenCalledWith('admin/integracion/reservas/test-order/checkout', { consumosMinibar: [{ item: 'Agua', cantidad: 2, precio: '1.25' }], metodoPagoConsumos: 'EFECTIVO', llavesRecibidas: true, observaciones: 'Acceso devuelto' });
});
