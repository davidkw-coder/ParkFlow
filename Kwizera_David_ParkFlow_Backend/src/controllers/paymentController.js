import {
  confirmPendingPayment,
  getPayment,
  getPaymentReceipt,
  listPayments,
  processPayment,
  voidPendingPayment,
} from '../services/paymentService.js';

export async function create(req, res, next) {
  try {
    const data = await processPayment(req.body, req.user.id);
    const message = data.payment.status === 'FAILED'
      ? 'Simulated Mobile Money payment failed; the parking session remains active.'
      : 'Payment recorded and parking session completed.';
    return res.status(201).json({
      success: true,
      message,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function list(req, res, next) {
  try {
    const data = await listPayments(req.user, {
      facilityId: req.query.facility_id,
      method: req.query.method,
      status: req.query.status,
      from: req.query.from,
      to: req.query.to,
      page: Number(req.query.page ?? 1),
      limit: Number(req.query.limit ?? 20),
    });
    return res.status(200).json({
      success: true,
      message: 'Payments retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getById(req, res, next) {
  try {
    const data = await getPayment(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: 'Payment retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function receipt(req, res, next) {
  try {
    const data = await getPaymentReceipt(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: 'Payment receipt retrieved successfully.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function confirm(req, res, next) {
  try {
    const data = await confirmPendingPayment(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Pending payment confirmed and parking session completed.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function voidPayment(req, res, next) {
  try {
    const data = await voidPendingPayment(req.params.id, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Pending payment voided; parking session remains active.',
      data,
    });
  } catch (error) {
    return next(error);
  }
}
