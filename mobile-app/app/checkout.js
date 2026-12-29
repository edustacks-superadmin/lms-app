import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { useLocalSearchParams, useRouter, useNavigation, Stack } from 'expo-router';
import { supabase } from '../lib/supabase';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ORG_CONFIG, getApiUrl } from '../config/organization';
import { initiatePayment, initiateCartPayment } from '../lib/payment';
import { getMemberWallet, debitStudentWallet, fulfillStudentEnrollment } from '../lib/walletPayment';
import { createRazorpayStandardOrder } from '../lib/razorpayLink';
import RazorpayCheckout from 'react-native-razorpay';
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

    // Order Bump state
    const [bumpProduct, setBumpProduct] = useState(null);
    const [includeBump, setIncludeBump] = useState(false);

    // Course Upgrade Credit state
    const [upgradeOption, setUpgradeOption] = useState(null);
    const [upgradeCredit, setUpgradeCredit] = useState(0);

    // Price calculation
    const [subtotal, setSubtotal] = useState(0);
    const [discount, setDiscount] = useState(0);
    const [total, setTotal] = useState(0);

    // Wallet Split-Payment states
    const [walletData, setWalletData] = useState(null);
    const [walletBalance, setWalletBalance] = useState(0);
    const [useWallet, setUseWallet] = useState(true);
    const [walletDeduction, setWalletDeduction] = useState(0);

    const [qrModalVisible, setQrModalVisible] = useState(false);
    const [qrOrderData, setQrOrderData] = useState(null);
    const [qrLoading, setQrLoading] = useState(false);

    useEffect(() => {
        setUpgradeOption(null);
        setUpgradeCredit(0);
        setAppliedCoupon(null);
        setCouponCode('');
        fetchData();
    }, [productId]);

    useEffect(() => {
        if (product) {
            calculatePrices();
        }
    }, [product, appliedCoupon, useWallet, walletBalance, includeBump, bumpProduct, upgradeOption]);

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

            // Fetch student wallet balance
            if (member?.id) {
                try {
                    const w = await getMemberWallet(member.id);
                    if (w) {
                        setWalletData(w);
                        setWalletBalance(w.total_balance || 0);
                    }
                } catch (wErr) {
                    console.error('Wallet fetch error in checkout:', wErr);
                }
            }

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

            // Fetch Course Upgrade Credit eligibility if member already bought a smaller pack
            if (member?.id && productData?.id) {
                try {
                    const upgRes = await fetch(getApiUrl(`/api/student/upgrade-options?memberId=${member.id}&productId=${productData.id}`)).then(r => r.json());
                    if (upgRes?.success && upgRes?.bestUpgrade) {
                        setUpgradeOption(upgRes.bestUpgrade);
                    }
                } catch {}
            }

            // Fetch 1 low-ticket companion add-on (Order Bump) matching branch or GS/Paper-I, excluding owned & conflicting branches
            if (productData.category_id) {
                try {
                    const detectBranch = (t) => {
                        const s = String(t || '').toLowerCase();
                        if (/\bmechanical\b|\bmech\b|399/.test(s)) return 'mech';
                        if (/\belectrical\b|\beee\b|400/.test(s)) return 'eee';
                        if (/\belectronics\b|\bece\b/.test(s)) return 'ece';
                        if (/\bcivil\b|398|443|387|388/.test(s)) return 'civil';
                        return 'general';
                    };
                    const mainBranch = detectBranch(productData.title);

                    const [{ data: bumpList }, { data: ownedOrders }, { data: mainCourses }] = await Promise.all([
                        supabase
                            .from('products')
                            .select('id, title, price, strikethrough_price, image')
                            .eq('institute_id', ORG_CONFIG.id)
                            .eq('category_id', productData.category_id)
                            .eq('is_active', true)
                            .neq('id', productData.id)
                            .gt('price', 0)
                            .lte('price', 499)
                            .order('price', { ascending: true })
                            .limit(20),
                        member?.id
                            ? supabase
                                .from('orders')
                                .select('product_id')
                                .eq('member_id', member.id)
                                .in('status', ['completed', 'COMPLETED', 'success', 'SUCCESS', 'paid', 'PAID'])
                            : Promise.resolve({ data: [] }),
                        supabase
                            .from('courses')
                            .select('id, allowed_products')
                            .contains('allowed_products', [productData.id]),
                    ]);
                    const ownedSet = new Set((ownedOrders || []).map(o => Number(o.product_id)).filter(Boolean));
                    // Exclude products whose courses are already 100% included in the main product (e.g. inside a Complete Combo)
                    const mainIncludedPids = new Set();
                    for (const c of (mainCourses || [])) {
                        if (Array.isArray(c.allowed_products)) {
                            // If a sub-product shares a course with the combo and is cheaper, it may already be bundled
                            c.allowed_products.forEach(pid => mainIncludedPids.add(Number(pid)));
                        }
                    }

                    const bump = (bumpList || []).find(b => {
                        if (ownedSet.has(Number(b.id))) return false;
                        const bBranch = detectBranch(b.title);
                        if (mainBranch !== 'general' && bBranch !== 'general' && bBranch !== mainBranch) return false;
                        if (/combo/i.test(productData.title) && mainIncludedPids.has(Number(b.id))) return false;
                        return true;
                    }) || null;
                    if (bump) setBumpProduct(bump);
                } catch {}
            }

            // Fetch active available coupons + any earned Scholarship Test rewards for this member
            try {
                const [{ data: offersData }, { data: rewardRows }] = await Promise.all([
                    supabase
                        .from('offers')
                        .select('*')
                        .eq('institute_id', ORG_CONFIG.id)
                        .eq('type', 'coupon')
                        .eq('status', 'active'),
                    member?.id
                        ? supabase
                            .from('scholarship_rewards')
                            .select('coupon_code')
                            .eq('member_id', member.id)
                        : Promise.resolve({ data: [] }),
                ]);

                const earnedCodes = new Set((rewardRows || []).map(r => String(r.coupon_code || '').toUpperCase()));
                if (offersData && offersData.length > 0) {
                    const currentPid = parseInt(productId);
                    const validCoupons = offersData.filter(o => {
                        const isEarnedScholarship = earnedCodes.has(String(o.code || '').toUpperCase());
                        if (!o.show_on_checkout && !isEarnedScholarship) return false;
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

        const bumpPrice = (includeBump && bumpProduct) ? (Number(bumpProduct.price) || 0) : 0;
        const basePrice = (Number(product.price) || 0) + bumpPrice;
        setSubtotal(basePrice);

        let discountAmount = 0;
        if (appliedCoupon) {
            if (appliedCoupon.discount_type === 'percentage' || appliedCoupon.discount_type === 'percent') {
                discountAmount = (basePrice * appliedCoupon.discount_value) / 100;

                // Apply max discount if exists
                if (appliedCoupon.max_discount_amount && discountAmount > appliedCoupon.max_discount_amount) {
                    discountAmount = appliedCoupon.max_discount_amount;
                }
            } else {
                discountAmount = appliedCoupon.discount_value;
            }
        }

        const upgCredit = (!includeBump && upgradeOption?.creditAmount > 0 && upgradeOption.creditAmount >= discountAmount)
            ? Number(upgradeOption.creditAmount)
            : 0;
        const effectiveDiscount = upgCredit > 0 ? upgCredit : discountAmount;

        setUpgradeCredit(upgCredit);
        setDiscount(upgCredit > 0 ? 0 : discountAmount);
        const discountedPrice = Math.max(0, basePrice - effectiveDiscount);

        let wDeduct = 0;
        if (!includeBump && useWallet && walletBalance > 0) {
            wDeduct = Math.min(walletBalance, discountedPrice);
        }
        setWalletDeduction(wDeduct);

        const finalPayable = Math.max(0, discountedPrice - wDeduct);
        setTotal(finalPayable);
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

            // Check if coupon is a restricted Scholarship Test reward
            if (/^SCHOLAR(40|25|15)$/i.test(code)) {
                if (!memberData?.id) {
                    setCouponError('Please login to use a Scholarship Test reward coupon');
                    setValidatingCoupon(false);
                    return;
                }
                const { data: rewardRows } = await supabase
                    .from('scholarship_rewards')
                    .select('id')
                    .eq('member_id', memberData.id)
                    .eq('coupon_code', code.toUpperCase())
                    .limit(1);
                if (!rewardRows || rewardRows.length === 0) {
                    setCouponError('This scholarship coupon is reserved for eligible Scholarship Test rankers only');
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



    const handlePayWithWallet = async () => {
        Alert.alert(
            'Unlock with Wallet',
            `Deduct ₹${walletDeduction.toFixed(2)} from your Mahesh IES Wallet to unlock "${product.title}" immediately?`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Confirm & Unlock',
                    onPress: async () => {
                        setProcessing(true);
                        try {
                            const debitRes = await debitStudentWallet({
                                memberId: memberData.id,
                                amount: walletDeduction,
                                source: 'PURCHASE',
                                description: `Full wallet payment for ${product.title}`
                            });

                            if (!debitRes.success) {
                                throw new Error(debitRes.error || 'Failed to debit wallet');
                            }

                            await fulfillStudentEnrollment({
                                memberId: memberData.id,
                                productId: product.id,
                                product,
                                userEmail: user.email,
                                userName: user?.user_metadata?.full_name || memberData.first_name || 'Student',
                                amountPaid: 0,
                                walletDeducted: walletDeduction,
                                paymentMethod: 'wallet',
                                razorpayPaymentId: `WLT_${debitRes.transactionId}`
                            });

                            setWalletBalance(debitRes.newBalance);

                            Alert.alert(
                                'Course Unlocked! 🎉',
                                `₹${walletDeduction.toFixed(2)} deducted from your wallet balance.\nRemaining wallet balance: ₹${debitRes.newBalance.toFixed(2)}.\n\nYour course access is now active!`,
                                [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                            );
                        } catch (err) {
                            console.error('Wallet payment error:', err);
                            Alert.alert('Payment Error', err.message || 'Could not complete wallet purchase');
                        } finally {
                            setProcessing(false);
                        }
                    }
                }
            ]
        );
    };

    const handleProceedToPay = async () => {
        if (total === 0) {
            if (walletDeduction > 0) {
                await handlePayWithWallet();
            } else {
                await createFreeEnrollment();
            }
            return;
        }

        // Paid Product Flow
        setProcessing(true);
        try {
            if (walletDeduction > 0) {
                // Split Payment Flow: Part Wallet + Part In-App Razorpay
                const standardOrder = await createRazorpayStandardOrder({
                    amount: total,
                    receipt: `spl_${Date.now()}`,
                    notes: {
                        product_id: String(product.id),
                        member_id: String(memberData?.id || ''),
                        wallet_deducted: String(walletDeduction)
                    }
                });

                const options = {
                    description: `Purchase ${product.title} (₹${walletDeduction} wallet + ₹${total.toFixed(2)} online)`,
                    image: product.image_url || 'https://xalbtjoykovnlbjeddtv.supabase.co/storage/v1/object/public/institute-assets/logo_1765636679232.jpg',
                    currency: 'INR',
                    key: standardOrder.keyId,
                    amount: standardOrder.amount,
                    name: ORG_CONFIG.name,
                    order_id: standardOrder.orderId,
                    prefill: {
                        email: user?.email || '',
                        contact: user?.phone || '',
                        name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Student'
                    },
                    theme: { color: ORG_CONFIG.colors.primary }
                };

                const paymentData = await RazorpayCheckout.open(options);

                // Online payment succeeded! Now debit wallet
                const debitRes = await debitStudentWallet({
                    memberId: memberData.id,
                    amount: walletDeduction,
                    source: 'PURCHASE',
                    referenceId: paymentData.razorpay_payment_id,
                    description: `Split payment for ${product.title} (₹${walletDeduction} wallet + ₹${total} Razorpay)`
                });

                if (debitRes.success) {
                    setWalletBalance(debitRes.newBalance);
                }

                // Fulfill enrollment and create order
                await fulfillStudentEnrollment({
                    memberId: memberData.id,
                    productId: product.id,
                    product,
                    userEmail: user.email,
                    userName: user?.user_metadata?.full_name || memberData.first_name || 'Student',
                    razorpayOrderId: paymentData.razorpay_order_id,
                    razorpayPaymentId: paymentData.razorpay_payment_id,
                    amountPaid: total,
                    walletDeducted: walletDeduction,
                    paymentMethod: 'wallet_split'
                });

                Alert.alert(
                    'Payment Successful! 🎉',
                    `Split payment complete!\n• ₹${walletDeduction.toFixed(2)} from Wallet\n• ₹${total.toFixed(2)} via UPI / Card\n\nYou now have full access to ${product.title}!`,
                    [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                );
            } else if (includeBump && bumpProduct) {
                const result = await initiateCartPayment(
                    { items: [product, bumpProduct], total },
                    user,
                    appliedCoupon?.code || null
                );

                if (result.success) {
                    Alert.alert(
                        'Payment Successful! 🎉',
                        `You have unlocked ${product.title} + ${bumpProduct.title}.`,
                        [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                    );
                }
            } else {
                // Standard full payment without wallet deduction
                const result = await initiatePayment(
                    { ...product, finalPrice: total, applyUpgradeCredit: upgradeCredit > 0 },
                    user,
                    upgradeCredit > 0 ? null : appliedCoupon?.code
                );

                if (result.success) {
                    Alert.alert(
                        'Payment Successful! 🎉',
                        `You have successfully purchased ${product.title}.`,
                        [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
                    );
                }
            }
        } catch (error) {
            console.log('Payment Flow Error:', error);
            if (error?.code !== 0 && !String(error?.description || '').toLowerCase().includes('cancel')) {
                Alert.alert('Payment Incomplete', error?.description || error?.message || 'Payment could not be completed');
            }
        } finally {
            setProcessing(false);
        }
    };

    const handleOpenQrCode = async () => {
        if (total <= 0) return;
        setQrLoading(true);
        try {
            // Create pending order for the split amount
            const { data: dbOrder, error: dbErr } = await supabase
                .from('orders')
                .insert({
                    member_id: memberData?.id,
                    user_id: memberData?.id,
                    user_email: user?.email,
                    product_id: product?.id,
                    amount: total,
                    original_price: product?.price || total,
                    discount_amount: upgradeCredit + discount + walletDeduction,
                    coupon_code: upgradeCredit > 0 ? null : (appliedCoupon?.code || null),
                    status: 'pending',
                    payment_method: walletDeduction > 0 ? 'wallet_split' : 'razorpay_parent_link',
                    payment_notes: [
                        walletDeduction > 0
                            ? `Split payment: ₹${walletDeduction.toFixed(2)} from Wallet + ₹${total.toFixed(2)} pending parent link`
                            : 'Pending parent payment link',
                        upgradeCredit > 0 ? `Course Upgrade Credit: ₹${upgradeCredit}` : null,
                    ].filter(Boolean).join(' | '),
                    institute_id: 10
                })
                .select()
                .single();

            if (dbErr) throw dbErr;

            setQrOrderData({
                orderId: `plink_${dbOrder.id}_${Date.now()}`,
                amount: Math.round(total * 100),
                currency: 'INR',
                dbOrderId: dbOrder.id,
                memberId: memberData?.id,
                productId: product?.id,
                walletDeduction: walletDeduction,
                description: walletDeduction > 0
                    ? `Purchase ${product.title} (₹${walletDeduction} Wallet + ₹${total.toFixed(2)} Remainder)`
                    : `Purchase ${product.title}`,
                prefill: {
                    email: user?.email || '',
                    contact: user?.phone || '',
                    name: user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Student'
                }
            });
            setQrModalVisible(true);
        } catch (err) {
            console.error('Failed to launch QR payment:', err);
            Alert.alert('Payment Error', err.message || 'Could not generate payment link');
        } finally {
            setQrLoading(false);
        }
    };

    const handleQrSuccess = async (paymentData) => {
        setQrModalVisible(false);
        setProcessing(true);
        try {
            const wDeduct = qrOrderData?.walletDeduction || 0;

            if (wDeduct > 0) {
                // Deduct wallet balance
                const debitRes = await debitStudentWallet({
                    memberId: memberData.id,
                    amount: wDeduct,
                    source: 'PURCHASE',
                    referenceId: paymentData.razorpay_payment_id,
                    description: `Split payment for ${product.title} (₹${wDeduct} Wallet + ₹${total.toFixed(2)} Parent Link)`
                });
                if (debitRes.success) {
                    setWalletBalance(debitRes.newBalance);
                }
            }

            // Fulfill enrollment and update order
            await fulfillStudentEnrollment({
                memberId: memberData.id,
                productId: product.id,
                product,
                userEmail: user.email,
                userName: user?.user_metadata?.full_name || memberData.first_name || 'Student',
                dbOrderId: qrOrderData?.dbOrderId,
                razorpayOrderId: paymentData.razorpay_order_id,
                razorpayPaymentId: paymentData.razorpay_payment_id,
                amountPaid: total,
                walletDeducted: wDeduct,
                paymentMethod: wDeduct > 0 ? 'wallet_split' : 'razorpay_parent_link'
            });

            Alert.alert(
                'Payment Received! 🎉',
                wDeduct > 0
                    ? `Payment received! ₹${wDeduct.toFixed(2)} was deducted from your wallet and ₹${total.toFixed(2)} was paid by parent. Your course access is now active!`
                    : `Your parent's payment of ₹${total.toFixed(2)} has been received and your course access is now active!`,
                [{ text: 'Go to My Courses', onPress: () => navigateToMyCourses() }]
            );
        } catch (err) {
            console.error('QR success activation error:', err);
            Alert.alert('Activation Note', 'Payment was captured successfully. Your courses are now available in My Courses.');
            navigateToMyCourses();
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

                {/* Mahesh IES Wallet Split-Payment Section */}
                {walletBalance > 0 ? (
                    <View className="bg-white p-4 mb-4 border-b border-gray-100">
                        <View className="flex-row items-center justify-between">
                            <View className="flex-row items-center flex-1 mr-3">
                                <View className="w-10 h-10 rounded-xl bg-emerald-50 items-center justify-center border border-emerald-200">
                                    <Ionicons name="wallet" size={22} color="#059669" />
                                </View>
                                <View className="ml-3 flex-1">
                                    <View className="flex-row items-center gap-2">
                                        <Text className="text-base font-bold text-slate-900">
                                            Mahesh IES Wallet
                                        </Text>
                                        <View className="bg-emerald-100 px-2 py-0.5 rounded-full">
                                            <Text className="text-[10px] font-extrabold text-emerald-800 tracking-wider">
                                                ACTIVE
                                            </Text>
                                        </View>
                                    </View>
                                    <Text className="text-xs text-slate-500 mt-0.5">
                                        Available Balance: <Text className="font-bold text-emerald-600">₹{walletBalance.toFixed(2)}</Text>
                                    </Text>
                                </View>
                            </View>

                            {/* Custom Interactive Toggle Button */}
                            <TouchableOpacity
                                onPress={() => setUseWallet(prev => !prev)}
                                activeOpacity={0.7}
                                style={{
                                    flexDirection: 'row',
                                    alignItems: 'center',
                                    paddingHorizontal: 12,
                                    paddingVertical: 7,
                                    borderRadius: 20,
                                    backgroundColor: useWallet ? '#ecfdf5' : '#f1f5f9',
                                    borderWidth: 1.5,
                                    borderColor: useWallet ? '#10b981' : '#cbd5e1'
                                }}
                            >
                                <Ionicons
                                    name={useWallet ? "checkmark-circle" : "ellipse-outline"}
                                    size={16}
                                    color={useWallet ? "#059669" : "#64748b"}
                                />
                                <Text style={{
                                    fontSize: 12,
                                    fontWeight: '700',
                                    color: useWallet ? '#065f46' : '#64748b',
                                    marginLeft: 4
                                }}>
                                    {useWallet ? 'Applied' : 'Apply'}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        {useWallet && walletDeduction > 0 && (
                            <View className="mt-3 pt-3 border-t border-dashed border-emerald-200 flex-row items-center justify-between">
                                <View className="flex-row items-center flex-1 mr-2">
                                    <Ionicons name="sparkles" size={14} color="#059669" />
                                    <Text className="text-xs font-semibold text-emerald-700 ml-1.5 flex-1">
                                        {total === 0
                                            ? '100% of course fee covered by your wallet balance!'
                                            : `₹${walletDeduction.toFixed(2)} wallet cash applied as instant discount!`}
                                    </Text>
                                </View>
                                <Text className="text-xs font-bold text-emerald-700">
                                    -₹{walletDeduction.toFixed(2)}
                                </Text>
                            </View>
                        )}
                    </View>
                ) : (
                    <View className="bg-amber-50 mx-4 mb-4 p-3.5 rounded-xl border border-amber-200 flex-row items-center justify-between">
                        <View className="flex-row items-center flex-1 mr-2">
                            <Ionicons name="gift-outline" size={20} color="#d97706" />
                            <Text className="text-xs text-amber-900 ml-2.5 flex-1 leading-4">
                                Invite friends to earn <Text className="font-extrabold text-amber-700">₹100 wallet cash</Text> per friend!
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => router.push('/(drawer)/refer')}
                            className="bg-amber-600 px-3 py-1.5 rounded-lg shadow-sm"
                        >
                            <Text className="text-[11px] font-bold text-white">Refer & Earn</Text>
                        </TouchableOpacity>
                    </View>
                )}

                {/* 1-Click Order Bump Add-On */}
                {bumpProduct && (
                    <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => setIncludeBump(prev => !prev)}
                        className={`mx-4 mb-3 p-3.5 rounded-2xl border-2 ${
                            includeBump ? 'bg-amber-50 border-amber-500' : 'bg-white border-dashed border-amber-400'
                        }`}
                    >
                        <View className="flex-row items-start">
                            <View className={`w-5 h-5 rounded-md mr-3 mt-0.5 items-center justify-center border ${
                                includeBump ? 'bg-amber-500 border-amber-500' : 'bg-white border-slate-300'
                            }`}>
                                {includeBump && <Ionicons name="checkmark" size={14} color="#ffffff" />}
                            </View>
                            <View className="flex-1">
                                <View className="flex-row items-center justify-between gap-2">
                                    <Text className="text-[11px] font-extrabold text-amber-800 uppercase">
                                        ⚡ One-Time Add-On
                                    </Text>
                                    <Text className="text-sm font-black text-amber-700">+₹{bumpProduct.price}</Text>
                                </View>
                                <Text className="text-xs font-bold text-slate-900 mt-0.5" numberOfLines={2}>
                                    Add {bumpProduct.title}
                                </Text>
                                <Text className="text-[11px] text-slate-500 mt-0.5">
                                    {includeBump
                                        ? (useWallet && walletBalance > 0
                                            ? 'Added! Wallet credit applies to single-item checkout only.'
                                            : 'Added to your order!')
                                        : 'Tap to bundle & save time on revision'}
                                </Text>
                            </View>
                        </View>
                    </TouchableOpacity>
                )}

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

                        {upgradeCredit > 0 && (
                            <View className="flex-row justify-between items-center bg-emerald-50 px-2.5 py-2 rounded-lg border border-emerald-200">
                                <View className="flex-row items-center">
                                    <Ionicons name="sparkles" size={14} color="#059669" />
                                    <Text className="text-emerald-800 font-semibold ml-1.5">Course Upgrade Credit</Text>
                                </View>
                                <Text className="text-emerald-700 font-bold">-₹{upgradeCredit.toFixed(2)}</Text>
                            </View>
                        )}

                        {discount > 0 && (
                            <View className="flex-row justify-between items-center">
                                <Text className="text-green-600">Discount ({appliedCoupon?.code})</Text>
                                <Text className="text-green-600 font-medium">-₹{discount.toFixed(2)}</Text>
                            </View>
                        )}

                        {walletDeduction > 0 && useWallet && (
                            <View className="flex-row justify-between items-center">
                                <View className="flex-row items-center">
                                    <Ionicons name="wallet-outline" size={15} color="#059669" />
                                    <Text className="text-emerald-700 font-medium ml-1.5">Mahesh IES Wallet (Applied)</Text>
                                </View>
                                <Text className="text-emerald-700 font-bold">-₹{walletDeduction.toFixed(2)}</Text>
                            </View>
                        )}

                        <View className="border-t border-gray-200 pt-3 mt-2">
                            <View className="flex-row justify-between items-center">
                                <Text className="text-lg font-bold text-slate-900">
                                    {walletDeduction > 0 && total > 0 ? 'Remaining to Pay' : 'Total'}
                                </Text>
                                <Text className="text-2xl font-bold text-blue-600">
                                    ₹{total.toFixed(2)}
                                </Text>
                            </View>
                        </View>

                        {walletDeduction > 0 && useWallet && (
                            <View className="bg-emerald-50 p-3 rounded-lg border border-emerald-200">
                                <Text className="text-center text-emerald-800 font-semibold text-xs">
                                    🎉 Saved ₹{walletDeduction.toFixed(2)} using your Mahesh IES Wallet!
                                </Text>
                            </View>
                        )}

                        {discount > 0 && walletDeduction === 0 && (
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
                {/* When total is 0 because of 100% wallet coverage */}
                {total === 0 && subtotal > 0 && walletDeduction > 0 ? (
                    <TouchableOpacity
                        className={`py-4 rounded-xl items-center flex-row justify-center gap-2 ${processing ? 'bg-emerald-400' : 'bg-emerald-600'}`}
                        onPress={handlePayWithWallet}
                        disabled={processing}
                    >
                        {processing ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <>
                                <Ionicons name="flash" size={20} color="#fff" />
                                <Text className="text-white font-bold text-base">
                                    ⚡ Unlock with Wallet (₹{walletDeduction.toFixed(2)})
                                </Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : (
                    /* Regular Free Enrollment or Online Split Payment */
                    <TouchableOpacity
                        className={`py-4 rounded-xl items-center ${processing ? 'bg-blue-400' : 'bg-blue-600'}`}
                        onPress={handleProceedToPay}
                        disabled={processing}
                    >
                        {processing ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <Text className="text-white font-bold text-lg">
                                {total === 0 
                                    ? 'Enroll for Free' 
                                    : (walletDeduction > 0 
                                        ? `Proceed to Pay Remaining ₹${total.toFixed(2)}` 
                                        : `Proceed to Pay ₹${total.toFixed(2)}`)}
                            </Text>
                        )}
                    </TouchableOpacity>
                )}

                {total > 0 && (
                    <TouchableOpacity
                        style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            paddingVertical: 13,
                            marginTop: 10,
                            borderRadius: 14,
                            backgroundColor: '#f0fdf4',
                            borderWidth: 1,
                            borderColor: '#bbf7d0'
                        }}
                        onPress={handleOpenQrCode}
                        disabled={processing || qrLoading}
                    >
                        {qrLoading ? (
                            <ActivityIndicator size="small" color="#16a34a" />
                        ) : (
                            <>
                                <Ionicons name="logo-whatsapp" size={19} color="#16a34a" />
                                <Text style={{ fontSize: 13, fontWeight: '800', color: '#15803d' }}>
                                    {walletDeduction > 0
                                        ? `Pay Remainder (₹${total.toFixed(2)}) via Parent Phone`
                                        : 'Pay via Father / Mother Phone (WhatsApp)'}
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
                    onError={(msg) => {
                        setQrModalVisible(false);
                        Alert.alert('Payment Incomplete', msg || 'Payment was not completed');
                    }}
                />
            </View>
        </SafeAreaView>
    );
}
