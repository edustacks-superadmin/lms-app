import { useEffect } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';

export default function StudentCheckoutRedirect() {
    const { productId, product_id, upgrade } = useLocalSearchParams();
    const router = useRouter();

    useEffect(() => {
        const pid = productId || product_id;
        if (pid) {
            router.replace(`/checkout?productId=${pid}${upgrade ? `&upgrade=${upgrade}` : ''}`);
        } else {
            router.replace('/(drawer)/cart');
        }
    }, [productId, product_id, upgrade]);

    return null;
}
