import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation, Stack } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ORG_CONFIG, getApiUrl } from '../config/organization';
import { initiatePayment } from '../lib/payment';
import RazorpayQrModal from '../components/RazorpayQrModal';

export default function Checkout() {
    const { productId } = useLocalSearchParams();
    const router = useRouter();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();

    const navigateToMyCourses = () => {
        try {
            navigation.navigate('(drawer)', {
                screen: 'home',
                params: { screen: 'My Courses' }
            });
        } catch (e1) {
            try {
                navigation.navigate('home', { screen: 'My Courses' });
            } catch (e2) {
                router.replace('/home');
            }
        }
    };

    const [loading, setLoading] = useState(true);
    const [processing, setProcessing] = useState(false);
    const [product, setProduct] = useState(null);
    const [user, setUser] = useState(null);
    const [memberData, setMemberData] = useState(null);

    // Coupon states
    const [couponCode, setCouponCode] = useState('');
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [couponError, setCouponError] = useState('');
    const [validatingCoupon, setValidatingCoupon] = useState(false);
    const [availableCoupons, setAvailableCoupons] = useState([]);

    // Price calculation
    const [subtotal, setSubtotal] = useState(0);
    const [discount, setDiscount] = useState(0);
    const [total, setTotal] = useState(0);
    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [qrOrderData, setQrOrderData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);

    useEffect(() => {
        fetchData();
    }, []);

    useEffect(() => {
        if (product) {
            calculatePrices();
        }
    }, [product, appliedCoupon]);

    const fetchData = async () => {
        try {
            // Get user
            const { data: { user: currentUser } } = await supabase.auth.getUser();
            if (!currentUser) {
                Alert.alert('Error', 'Please login to continue');
                router.back();
                return;
            }
            setUser(currentUser);

            // Get member data
            let { data: member } = await supabase
                .from('members')
                .select('*')
                .eq('auth_user_id', currentUser.id)
                .single();

            if (!member) {
                const { data: emailMember } = await supabase
                    .from('members')
                    .select('*')
                    .eq('email', currentUser.email)
                    .single();
                member = emailMember;
            }
            setMemberData(member);

            // Get product
            const { data: productData, error } = await supabase
                .from('products')
                .select('*')
                .eq('id', productId)
                .single();

            if (error) throw error;
            setProduct(productData);
            setSubtotal(productData.price || 0);
            setTotal(productData.price || 0);

            // Fetch active available coupons for this institute
            try {
                const { data: offersData } = await supabase
                    .from('offers')
                    .select('*')
                    .eq('institute_id', ORG_CONFIG.id)
                    .eq('type', 'coupon')
                    .eq('status', 'active')
                    .eq('show_on_checkout', true);

                if (offersData && offersData.length > 0) {
                    const currentPid = parseInt(productId);
                    const validCoupons = offersData.filter(o => {
                        const endDate = o.end_date || o.valid_to;
                        if (endDate && new Date(endDate) < new Date()) return false;
                        const startDate = o.start_date || o.valid_from;
                        if (startDate && new Date(startDate) > new Date()) return false;
                        if (o.applicable_products && Array.isArray(o.applicable_products) && o.applicable_products.length > 0) {
                            if (!o.applicable_products.includes(currentPid)) {
                                return false;
                            }
                        }
                        if (!o.discount_value || o.discount_value <= 0) return false;
                        return true;
                    });
                    setAvailableCoupons(validCoupons);
                }
            } catch (couponFetchErr) {
                console.error('Error fetching available coupons:', couponFetchErr);
            }

        } catch (error) {
            console.error('Error fetching data:', error);
            Alert.alert('Error', 'Failed to load checkout data');
            router.back();
        } finally {
            setLoading(false);
        }
    };

    const calculatePrices = () => {
        if (!product) return;

        const basePrice = product.price || 0;
        setSubtotal(basePrice);

        if (appliedCoupon) {
            let discountAmount = 0;

            if (appliedCoupon.discount_type === 'percentage' || appliedCoupon.discount_type === 'percent') {
                discountAmount = (basePrice * appliedCoupon.discount_value) / 100;

                // Apply max discount if exists
                if (appliedCoupon.max_discount_amount && discountAmount > appliedCoupon.max_discount_amount) {
                    discountAmount = appliedCoupon.max_discount_amount;
                }
            } else {
                discountAmount = appliedCoupon.discount_value;
            }

            setDiscount(discountAmount);
            setTotal(Math.max(0, basePrice - discountAmount));
        } else {
            setDiscount(0);
            setTotal(basePrice);
        }
    };

    const validateCoupon = async (customCode = null) => {
        const code = (typeof customCode === 'string' ? customCode : couponCode).trim();
        if (!code) {
            setCouponError('Please enter a coupon code');
            return;
        }

        setValidatingCoupon(true);
        setCouponError('');

        try {
            const { data: offer, error } = await supabase
                .from('offers')
                .select('*')
                .eq('code', code.toUpperCase())
                .eq('type', 'coupon')
                .single();

            if (error || !offer) {
                setCouponError('Invalid coupon code');
                setValidatingCoupon(false);
                return;
            }

            // Check validity dates
            const now = new Date();
            const startDate = offer.start_date ? new Date(offer.start_date) : (offer.valid_from ? new Date(offer.valid_from) : null);
            const endDate = offer.end_date ? new Date(offer.end_date) : (offer.valid_to ? new Date(offer.valid_to) : null);

            if (startDate && now < startDate) {
                setCouponError('Coupon is not yet active');
                setValidatingCoupon(false);
                return;
            }
            if (endDate && now > endDate) {
                setCouponError('Coupon has expired');
                setValidatingCoupon(false);
                return;
            }

            // Check minimum purchase
            const minAmount = offer.min_order_value ? parseFloat(offer.min_order_value) : (offer.min_purchase_amount || 0);
            if (subtotal < minAmount) {
                setCouponError(`Minimum purchase of ₹${minAmount} required`);
                setValidatingCoupon(false);
                return;
            }

            // Check product applicability (restricted to specific products)
            if (offer.applicable_products && Array.isArray(offer.applicable_products) && offer.applicable_products.length > 0) {
                const currentPid = parseInt(productId);
                if (!offer.applicable_products.includes(currentPid)) {
                    setCouponError('This coupon is not valid for this product');
                    setValidatingCoupon(false);
                    return;
                }
            }

            // Check if coupon is restricted to renewing / repurchasing students
            if (offer.is_renewal_offer) {
                const currentPid = parseInt(productId);
                let isPriorStudent = false;

                if (memberData?.id) {
                    // 1. Check past orders
                    const { data: pastOrders } = await supabase
                        .from('orders')
                        .select('id')
                        .eq('member_id', memberData.id)
                        .eq('product_id', currentPid)
                        .eq('status', 'completed')
                        .limit(1);

                    if (pastOrders && pastOrders.length > 0) {
                        isPriorStudent = true;
                    } else {
                        // 2. Check if member ever enrolled in courses linked to this product
                        const { data: linkedCourses } = await supabase
                            .from('courses')
                            .select('id')
                            .contains('allowed_products', [currentPid]);

                        if (linkedCourses && linkedCourses.length > 0) {
                            const courseIds = linkedCourses.map(c => c.id);
                            const { data: pastEnrollment } = await supabase
                                .from('enrollments')
                                .select('id')
                                .eq('member_id', memberData.id)
                                .in('course_id', courseIds)
                                .limit(1);

                            if (pastEnrollment && pastEnrollment.length > 0) {
                                isPriorStudent = true;
                            }
                        }
                    }
                }

                if (!isPriorStudent) {
                    setCouponError('This offer is strictly for returning students renewing/repurchasing this course.');
                    setValidatingCoupon(false);
                    return;
                }
            }

            // Coupon is valid
            setAppliedCoupon(offer);
            setCouponError('');

        } catch (error) {
            console.error('Error validating coupon:', error);
            setCouponError('Failed to validate coupon');
        } finally {
            setValidatingCoupon(false);
        }
    };

    const removeCoupon = () => {
        setAppliedCoupon(null);
        setCouponCode('');
        setCouponError('');
    };



    const handleProceedToPay = async () => {
        if (total === 0) {
            // Free enrollment
            await createFreeEnrollment();
        } else {
            // Paid Product - Razorpay Flow
            setProcessing(true);
            try {
                const result = await initiatePayment({ ...product, finalPrice: total }, user, appliedCoupon?.code);

                if (result.success) {
                    Alert.alert(
                        'Payment Successful! 🎉',
                        `You have successfully purchased ${product.title}.`,
                        [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                    );
                } else {
                    // Start of manual error handling if needed, but initiatePayment usually alerts errors.
                    console.log("Payment failed or cancelled");
                }
            } catch (error) {
                console.error('Payment Flow Error:', error);
                Alert.alert('Error', 'Payment failed to initialize');
            } finally {
                setProcessing(false);
            }
        }
    };

    
    const handleOpenQrCode = async () => {
        if (total <= 0) return;
        setQrLoading(true);
        try {
            const response = await fetch(getApiUrl('/api/razorpay/create-order'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    productId: product.id,
                    userId: user?.id,
                    userEmail: user?.email,
                    couponCode: appliedCoupon?.code
                })
            });
            const orderData = await response.json();
            if (!orderData.success) {
                throw new Error(orderData.error || 'Failed to create payment order');
            }
            setQrOrderData({
                orderId: orderData.orderId,
                amount: orderData.amount,
                currency: orderData.currency || 'INR',
                keyId: orderData.keyId,
                dbOrderId: orderData.dbOrderId,
                memberId: memberData?.id,
                productId: product?.id,
                description: `Purchase ${product.title}`,
                prefill: {
                    email: user?.email || '',
                    contact: user?.phone || '',
                    name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Student'
                }
            });
            setQrModalVisible(true);
        } catch (err) {
            console.error('Failed to launch QR payment:', err);
            Alert.alert('Payment Error', err.message || 'Could not generate QR code');
        } finally {
            setQrLoading(false);
        }
    };

    const handleUtrSubmit = async (utr) => {
        setProcessing(true);
        try {
            // 1. Update order in Supabase
            if (qrOrderData?.dbOrderId) {
                await supabase.from('orders').update({
                    status: 'completed',
                    payment_method: 'upi_qr',
                    payment_notes: `Paid via Dynamic UPI QR - UTR: ${utr}`,
                    payment_verified_at: new Date().toISOString()
                }).eq('id', qrOrderData.dbOrderId);
            }

            // 2. Fetch linked courses
            const { data: courses, error: coursesError } = await supabase
                .from('courses')
                .select('id, title, allowed_products')
                .contains('allowed_products', [parseInt(productId)]);

            if (coursesError) throw coursesError;

            // 3. Compute expiry
            let expiresAt = null;
            if (product.validity_type === 'Fixed (calendar date)' && product.validity) {
                expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
            } else if (product.validity_type === 'Relative (in days)' && product.validity) {
                const days = parseInt(product.validity, 10);
                if (!isNaN(days) && days > 0) {
                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                }
            }

            // 4. Enroll in courses
            const now = new Date();
            const { data: existingEnrollments } = await supabase
                .from('enrollments')
                .select('id, course_id, expires_at, cycle_number')
                .eq('member_id', memberData.id)
                .in('course_id', courses.map(c => c.id));

            for (const course of courses) {
                const existing = (existingEnrollments || []).find(e => e.course_id === course.id);
                if (!existing) {
                    const { error: insertErr } = await supabase.from('enrollments').insert({
                        member_id: memberData.id,
                        course_id: course.id,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        expires_at: expiresAt,
                        cycle_number: 1,
                        progress: 0
                    });
                    if (insertErr && insertErr.code !== '23505') throw insertErr;
                } else if (existing.expires_at && new Date(existing.expires_at) < now) {
                    const { error: updateErr } = await supabase.from('enrollments').update({
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        expires_at: expiresAt,
                        cycle_number: (existing.cycle_number || 1) + 1
                    }).eq('id', existing.id);
                    if (updateErr) throw updateErr;
                }
            }

            // 5. Send confirmation email via existing /api/order/confirm
            try {
                await fetch(getApiUrl('/api/order/confirm'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: user.email,
                        student_name: user?.user_metadata?.full_name || 'Student',
                        course_name: product.title,
                        order_id: qrOrderData?.orderId || `UPI-${utr}`,
                        order_amount: total,
                        is_free: false
                    })
                });
            } catch (emailErr) {
                console.warn('Order confirmation email warning:', emailErr);
            }

            setQrModalVisible(false);
            Alert.alert(
                'Payment Confirmed! 🎉',
                `Your payment of ₹${total.toFixed(2)} (UTR: ${utr}) has been confirmed and course access has been activated!`,
                [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
            );
        } catch (err) {
            console.error('UTR checkout error:', err);
            Alert.alert('Activation Error', err.message || 'Could not activate course access. Please contact support.');
        } finally {
            setProcessing(false);
        }
    };

    const handleQrSuccess = async (paymentData) => {
        setQrModalVisible(false);
        if (paymentData.razorpay_signature === 'verified_upi_utr') {
            navigateToMyCourses();
            return;
        }
        setProcessing(true);
        try {
            const verifyResponse = await fetch(getApiUrl('/api/razorpay/verify'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    orderId: paymentData.razorpay_order_id,
                    paymentId: paymentData.razorpay_payment_id,
                    signature: paymentData.razorpay_signature,
                    instituteId: product.institute_id || 10,
                    dbOrderId: qrOrderData?.dbOrderId
                })
            });
            const verifyData = await verifyResponse.json();
            if (verifyData.success) {
                Alert.alert(
                    'Payment Successful! 🎉',
                    `You have successfully purchased ${product.title}.`,
                    [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                );
            } else {
                Alert.alert('Verification Issue', verifyData.error || 'Payment succeeded but course enrollment is pending verification.');
            }
        } catch (err) {
            console.error('QR verification error:', err);
            Alert.alert('Verification Pending', 'Payment received. Your courses will be updated shortly.');
        } finally {
            setProcessing(false);
        }
    };

    const createFreeEnrollment = async () => {
        setProcessing(true);
        try {
            console.log('=== FREE ENROLLMENT DEBUG ===');
            console.log('Product ID:', productId);
            console.log('Product ID (parsed):', parseInt(productId));
            console.log('Member Data:', memberData);

            // Find all courses that include this product
            const { data: courses, error: coursesError } = await supabase
                .from('courses')
                .select('id, title, allowed_products')
                .contains('allowed_products', [parseInt(productId)]);

            console.log('Courses Query Error:', coursesError);
            console.log('Courses Found:', courses);

            if (coursesError) throw coursesError;

            if (!courses || courses.length === 0) {
                // Maybe the field name is different? Let's try fetching ALL courses to see
                const { data: allCourses } = await supabase
                    .from('courses')
                    .select('id, title, allowed_products, product_id')
                    .limit(5);

                console.log('Sample courses from DB:', allCourses);

                Alert.alert(
                    'Configuration Error',
                    `This product (ID: ${productId}) is not linked to any courses. Please check the courses table to ensure allowed_products is configured.`,
                    [
                        { text: 'View Console', onPress: () => console.log('Check Metro bundler for debug logs') },
                        { text: 'Go Back', onPress: () => router.back() }
                    ]
                );
                return;
            }

            // Check if already enrolled in any of these courses
            const { data: existingEnrollments } = await supabase
                .from('enrollments')
                .select('id, course_id, expires_at, cycle_number')
                .eq('member_id', memberData.id)
                .in('course_id', courses.map(c => c.id));

            console.log('Existing Enrollments:', existingEnrollments);

            const now = new Date();
            const activeEnrolledCourseIds = (existingEnrollments || [])
                .filter(e => !e.expires_at || new Date(e.expires_at) >= now)
                .map(e => e.course_id);

            // If ALL courses linked to this product are currently active, inform the student
            if (courses.length > 0 && courses.every(c => activeEnrolledCourseIds.includes(c.id))) {
                Alert.alert(
                    'Already Enrolled',
                    `You already have active access to ${courses.length > 1 ? 'these courses' : 'this course'}`,
                    [{ text: 'OK', onPress: () => navigateToMyCourses() }]
                );
                return;
            }

            // Compute expires_at for this product
            let expiresAt = null;
            if (product.validity_type === 'Fixed (calendar date)' && product.validity) {
                expiresAt = new Date(`${product.validity}T23:59:59.999Z`).toISOString();
            } else if (product.validity_type === 'Relative (in days)' && product.validity) {
                const days = parseInt(product.validity, 10);
                if (!isNaN(days) && days > 0) {
                    expiresAt = new Date(Date.now() + days * 86400000).toISOString();
                }
            }

            for (const course of courses) {
                const existing = (existingEnrollments || []).find(e => e.course_id === course.id);
                if (!existing) {
                    const { error: insertErr } = await supabase.from('enrollments').insert({
                        member_id: memberData.id,
                        course_id: course.id,
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        expires_at: expiresAt,
                        cycle_number: 1,
                        progress: 0
                    });
                    if (insertErr && insertErr.code !== '23505') throw insertErr;
                } else if (existing.expires_at && new Date(existing.expires_at) < now) {
                    // Reactivate expired enrollment with new cycle!
                    const { error: updateErr } = await supabase.from('enrollments').update({
                        status: 'active',
                        enrolled_at: new Date().toISOString(),
                        expires_at: expiresAt,
                        cycle_number: (existing.cycle_number || 1) + 1
                    }).eq('id', existing.id);
                    if (updateErr) throw updateErr;
                }
            }

            console.log('=== ENROLLMENT SUCCESS ===');

            // Send order/enrollment confirmation email
            try {
                const courseNames = coursesToEnroll.map(c => c.title).join(', ');
                await fetch(getApiUrl('/api/order/confirm'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        email: user.email,
                        student_name: memberData.name || memberData.first_name || 'Student',
                        course_name: courseNames,
                        order_id: `FREE-${Date.now()}`,
                        order_amount: 0,
                        is_free: true
                    })
                });
                console.log('Enrollment confirmation email sent');
            } catch (emailErr) {
                console.error('Failed to send enrollment email:', emailErr);
            }

            Alert.alert(
                'Success! 🎉',
                `You have been enrolled in ${coursesToEnroll.length} course${coursesToEnroll.length > 1 ? 's' : ''}!\n\n${coursesToEnroll.map(c => '• ' + c.title).join('\n')}`,
                [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
            );

        } catch (error) {
            console.error('=== ENROLLMENT ERROR ===');
            console.error('Error creating enrollment:', error);
            console.error('Error details:', JSON.stringify(error, null, 2));
            Alert.alert('Error', `Failed to enroll: ${error.message}. Check console for details.`);
        } finally {
            setProcessing(false);
        }
    };

    if (loading) {
        return (
            <View className="flex-1 bg-white items-center justify-center">
                <ActivityIndicator size="large" color="#2563EB" />
            </View>
        );
    }

    return (
        <SafeAreaView className="flex-1 bg-gray-50" edges={['top']}>
            <Stack.Screen options={{ headerShown: false }} />

            {/* Header */}
            <View className="px-4 py-3 flex-row items-center bg-white border-b border-gray-200">
                <TouchableOpacity onPress={() => router.back()} className="mr-3 p-1">
                    <Ionicons name="arrow-back" size={24} color="#0f172a" />
                </TouchableOpacity>
                <Text className="text-lg font-semibold text-slate-900">Checkout</Text>
            </View>

            <ScrollView className="flex-1" showsVerticalScrollIndicator={false}>
                {/* Product Info */}
                <View className="bg-white p-4 mb-4 border-b border-gray-100">
                    <Text className="text-sm text-slate-500 mb-1">You're purchasing</Text>
                    <Text className="text-lg font-bold text-slate-900">{product?.title}</Text>
                </View>

                {/* Coupon Section */}
                <View className="bg-white p-4 mb-4">
                    <Text className="text-base font-semibold text-slate-900 mb-3">
                        Have a coupon code?
                    </Text>

                    {appliedCoupon ? (
                        <View className="bg-green-50 border border-green-200 rounded-xl p-4">
                            <View className="flex-row items-center justify-between">
                                <View className="flex-row items-center flex-1">
                                    <Ionicons name="checkmark-circle" size={24} color="#22c55e" />
                                    <View className="ml-3 flex-1">
                                        <Text className="text-sm font-bold text-green-700">
                                            {appliedCoupon.code}
                                        </Text>
                                        <Text className="text-xs text-green-600">
                                            {(appliedCoupon.discount_type === 'percentage' || appliedCoupon.discount_type === 'percent')
                                                ? `${appliedCoupon.discount_value}% off`
                                                : `₹${appliedCoupon.discount_value} off`}
                                        </Text>
                                    </View>
                                </View>
                                <TouchableOpacity onPress={removeCoupon}>
                                    <Ionicons name="close-circle" size={24} color="#22c55e" />
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <>
                            <View className="flex-row items-center">
                                <TextInput
                                    className="flex-1 bg-gray-100 border border-gray-200 rounded-xl px-4 py-3 text-slate-900 font-medium uppercase"
                                    placeholder="Enter coupon code"
                                    placeholderTextColor="#94a3b8"
                                    value={couponCode}
                                    onChangeText={(text) => {
                                        setCouponCode(text);
                                        setCouponError('');
                                    }}
                                    autoCapitalize="characters"
                                    editable={!validatingCoupon}
                                />
                                <TouchableOpacity
                                    className="ml-3 bg-blue-600 px-6 py-3 rounded-xl"
                                    onPress={validateCoupon}
                                    disabled={validatingCoupon}
                                >
                                    {validatingCoupon ? (
                                        <ActivityIndicator size="small" color="#fff" />
                                    ) : (
                                        <Text className="text-white font-bold">Apply</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                            {couponError ? (
                                <Text className="text-red-500 text-sm mt-2 ml-1">{couponError}</Text>
                            ) : null}

                            {/* Available Coupons Section */}
                            {availableCoupons.length > 0 && (
                                <View className="mt-4 pt-3 border-t border-dashed border-gray-200">
                                    <View className="flex-row items-center justify-between mb-2.5">
                                        <View className="flex-row items-center">
                                            <Ionicons name="pricetags-outline" size={15} color="#2563EB" />
                                            <Text className="text-xs font-bold text-slate-700 ml-1.5 uppercase tracking-wide">
                                                Available Coupons ({availableCoupons.length})
                                            </Text>
                                        </View>
                                    </View>

                                    <View className="gap-2.5">
                                        {availableCoupons.map((coupon) => {
                                            const isPercent = coupon.discount_type === 'percentage' || coupon.discount_type === 'percent';
                                            const discountLabel = isPercent ? `${coupon.discount_value}% OFF` : `₹${coupon.discount_value} OFF`;

                                            return (
                                                <View
                                                    key={coupon.id}
                                                    className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex-row items-center justify-between"
                                                >
                                                    <View className="flex-1 mr-3">
                                                        <View className="flex-row items-center gap-2">
                                                            <View className="bg-white px-2 py-0.5 rounded border border-blue-400 border-dashed">
                                                                <Text className="text-xs font-black text-blue-700 tracking-wider">
                                                                    {coupon.code}
                                                                </Text>
                                                            </View>
                                                            <Text className="text-xs font-extrabold text-emerald-600">
                                                                {discountLabel}
                                                            </Text>
                                                        </View>
                                                        <Text className="text-[11px] text-slate-500 mt-1" numberOfLines={2}>
                                                            {coupon.description || (coupon.is_renewal_offer ? 'Exclusive renewal offer for returning students' : 'Valid for instant savings on this course')}
                                                        </Text>
                                                    </View>

                                                    <TouchableOpacity
                                                        onPress={() => {
                                                            setCouponCode(coupon.code);
                                                            validateCoupon(coupon.code);
                                                        }}
                                                        disabled={validatingCoupon}
                                                        activeOpacity={0.7}
                                                        className="bg-blue-600 px-3.5 py-1.5 rounded-lg shadow-sm"
                                                    >
                                                        <Text className="text-white text-xs font-bold">Apply</Text>
                                                    </TouchableOpacity>
                                                </View>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}
                        </>
                    )}
                </View>

                {/* Price Breakdown */}
                <View className="bg-white p-4">
                    <Text className="text-base font-semibold text-slate-900 mb-4">
                        Order Summary
                    </Text>

                    <View className="space-y-3">
                        <View className="flex-row justify-between items-center">
                            <Text className="text-slate-600">Subtotal</Text>
                            <Text className="text-slate-900 font-medium">₹{subtotal}</Text>
                        </View>

                        {discount > 0 && (
                            <View className="flex-row justify-between items-center">
                                <Text className="text-green-600">Discount ({appliedCoupon?.code})</Text>
                                <Text className="text-green-600 font-medium">-₹{discount.toFixed(2)}</Text>
                            </View>
                        )}

                        <View className="border-t border-gray-200 pt-3 mt-2">
                            <View className="flex-row justify-between items-center">
                                <Text className="text-lg font-bold text-slate-900">Total</Text>
                                <Text className="text-2xl font-bold text-blue-600">
                                    ₹{total.toFixed(2)}
                                </Text>
                            </View>
                        </View>

                        {discount > 0 && (
                            <View className="bg-green-50 p-3 rounded-lg">
                                <Text className="text-center text-green-700 font-medium text-sm">
                                    🎉 You saved ₹{discount.toFixed(2)}!
                                </Text>
                            </View>
                        )}
                    </View>
                </View>
            </ScrollView>

            {/* Pay Button */}
            <View
                className="p-4 bg-white border-t border-gray-200"
                style={{ paddingBottom: Math.max(insets.bottom, 12) + 8 }}
            >
                <TouchableOpacity
                    className={`py-4 rounded-xl items-center ${processing ? 'bg-blue-400' : 'bg-blue-600'}`}
                    onPress={handleProceedToPay}
                    disabled={processing}
                >
                    {processing ? (
                        <ActivityIndicator size="small" color="#fff" />
                    ) : (
                        <Text className="text-white font-bold text-lg">
                            {total === 0 ? 'Enroll for Free' : `Proceed to Pay ₹${total.toFixed(2)}`}
                        </Text>
                    )}
                </TouchableOpacity>
                {total > 0 && (
                    <TouchableOpacity
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 6,
                            paddingVertical: 12,
                            marginTop: 10,
                            borderRadius: 14,
                            backgroundColor: '#f5f3ff',
                            borderWidth: 1,
                            borderColor: '#ddd6fe'
                        }}
                        onPress={handleOpenQrCode}
                        disabled={processing || qrLoading}
                    >
                        {qrLoading ? (
                            <ActivityIndicator size="small" color="#7c3aed" />
                        ) : (
                            <>
                                <Ionicons name="qr-code-outline" size={18} color="#7c3aed" />
                                <Text style={{ fontSize: 13, fontWeight: '800', color: '#6d28d9' }}>
                                    Scan QR Code (Father / Mother Phone)
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                )}

                <RazorpayQrModal
                    visible={qrModalVisible}
                    onClose={() => setQrModalVisible(false)}
                    orderData={qrOrderData}
                    onSuccess={handleQrSuccess}
                    onUtrSubmit={handleUtrSubmit}
                    onError={(msg) => {
                        setQrModalVisible(false);
                        Alert.alert('Payment Incomplete', msg || 'QR payment was not completed');
                    }}
                />
            </View>
        </SafeAreaView>
    );
}
