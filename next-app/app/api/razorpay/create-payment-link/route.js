import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import Razorpay from 'razorpay';

export const runtime = 'nodejs';

export async function POST(request) {
    try {
        const body = await request.json();
        const { amount, description, userEmail, userName, userPhone, notes = {} } = body;

        const numAmount = parseFloat(amount);
        if (isNaN(numAmount) || numAmount <= 0) {
            return NextResponse.json({ success: false, error: 'Invalid payment amount' }, { status: 400 });
        }

        const instituteSettings = await prisma.institute_settings.findUnique({
            where: { id: 10 },
            select: { razorpay_key_id: true, razorpay_key_secret: true }
        });

        if (!instituteSettings?.razorpay_key_id || !instituteSettings?.razorpay_key_secret) {
            return NextResponse.json({ success: false, error: 'Razorpay configuration missing' }, { status: 500 });
        }

        const razorpay = new Razorpay({
            key_id: instituteSettings.razorpay_key_id,
            key_secret: instituteSettings.razorpay_key_secret
        });

        const paymentLink = await razorpay.paymentLink.create({
            amount: Math.round(numAmount * 100), // In paise
            currency: 'INR',
            accept_partial: false,
            description: description || 'Mahesh IES Academy Payment',
            customer: {
                name: userName || 'Student Aspirant',
                email: userEmail || 'student@maheshiesacademy.com',
                contact: userPhone || ''
            },
            notify: {
                sms: false,
                email: false
            },
            reminder_enable: false,
            notes: {
                ...notes,
                source: 'mobile_parent_qr_link'
            }
        });

        const shareMessage = `🎯 *Mahesh IES Academy — Student Fee Payment*\n\nHi Dad / Mom, please complete my course fee of *₹${numAmount}* using this official secure link:\n\n👉 ${paymentLink.short_url}\n\n(You can pay directly via Google Pay, PhonePe, Paytm, or Debit Card)`;
        const whatsappUrl = `https://api.whatsapp.com/send?text=${encodeURIComponent(shareMessage)}`;

        return NextResponse.json({
            success: true,
            paymentLinkId: paymentLink.id,
            shortUrl: paymentLink.short_url,
            orderId: paymentLink.order_id,
            amount: numAmount,
            whatsappUrl,
            shareMessage
        });
    } catch (error) {
        console.error('Error creating payment link:', error);
        return NextResponse.json({ success: false, error: error.message || 'Failed to create payment link' }, { status: 500 });
    }
}
