export default function manifest() {
    return {
        name: 'Mahesh IES Academy',
        short_name: 'Mahesh IES',
        description: 'Online Learning Management System & Test Series',
        start_url: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#1d4ed8',
        icons: [
            {
                src: '/default-favicon.ico',
                sizes: 'any',
                type: 'image/x-icon',
            },
        ],
    };
}
