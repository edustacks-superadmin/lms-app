import { Redirect } from 'expo-router';

export default function StudentStoreRedirect() {
    return <Redirect href="/(drawer)/home?tab=Store" />;
}
