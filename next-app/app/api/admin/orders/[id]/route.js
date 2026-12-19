import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabaseAdmin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(_request, { params }) {
    try {
        const { id } = await params;
        const orderId = parseInt(id, 10);

        if (isNaN(orderId) || orderId <= 0) {
            return NextResponse.json({ error: 'Invalid order ID' }, { status: 400 });
        }

        const { data: deleted, error } = await supabaseAdmin
            .from('orders')
            .delete()
            .eq('id', orderId)
            .select('id, user_email, product_id, amount, status')
            .maybeSingle();

        if (error) {
            console.error('Error deleting order:', error);
            return NextResponse.json({ error: error.message || 'Failed to delete order' }, { status: 500 });
        }

        if (!deleted) {
            return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, deleted });
    } catch (error) {
        console.error('Server error deleting order:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
