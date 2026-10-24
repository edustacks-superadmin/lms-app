import { PrismaClient } from '@prisma/client'

const getDatabaseUrl = () => {
    let url = process.env.DATABASE_URL || "postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true";
    if (url.includes('pooler.supabase.com:5432')) {
        url = url.replace('pooler.supabase.com:5432', 'pooler.supabase.com:6543');
        if (!url.includes('pgbouncer=true')) {
            url += (url.includes('?') ? '&' : '?') + 'pgbouncer=true';
        }
    }
    return url;
};

const prismaClientSingleton = () => {
    return new PrismaClient({
        datasources: {
            db: {
                url: getDatabaseUrl()
            }
        },
        log: ['error'],
    })
}

const globalForPrisma = globalThis

export const prisma = globalForPrisma.prismaGlobal ?? prismaClientSingleton()

export default prisma

if (process.env.NODE_ENV !== 'production') globalForPrisma.prismaGlobal = prisma
