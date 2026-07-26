export interface PaymentCompletedPayload {

    paymentId: string;

    transactionId: string;

    amount: number;

    currency: string;

    partnerId: string;

    customerId: string;

}