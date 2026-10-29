require('dotenv').config({ path: '.env.local' });
require('dotenv').config({ path: '.env' });
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: process.env.DATABASE_URL || 'postgresql://postgres.xalbtjoykovnlbjeddtv:beTheBest12321@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true'
        }
    }
});

const INSTITUTE_ID = 10n;

const SYLLABUS_TAXONOMY = [
    {
        unit: 'Unit I: Building Materials and Construction Practices',
        chapters: [
            '1.1 Bricks & Clay Products',
            '1.2 Stones & Quarrying',
            '1.3 Aggregates & M-Sand',
            '1.4 Cement & Lime',
            '1.5 Timber & Wood Products',
            '1.6 Modern & Recycled Materials (Glass, Plastics, FRP)',
            '1.7 Concrete Properties & Testing',
            '1.8 Concrete Mix Design, Admixtures & SCC',
            '1.9 Masonry Construction (Stone, Brick, Block Masonry)',
            '1.10 Construction Equipment & Formwork',
            '1.11 Building Bye-laws & Regulations in Tamil Nadu',
            '1.12 Building Services, Fire Safety & Acoustics'
        ]
    },
    {
        unit: 'Unit II: Engineering Survey',
        chapters: [
            '2.1 Fundamentals of Surveying & Chain Surveying',
            '2.2 Compass Surveying',
            '2.3 Plane Table Surveying',
            '2.4 Levelling & Contouring',
            '2.5 Computation of Area & Volume',
            '2.6 Longitudinal & Cross Sections (L.S. & C.S.)',
            '2.7 Theodolite Surveying',
            '2.8 Traversing & Traverse Adjustments',
            '2.9 Tacheometric Surveying',
            '2.10 Triangulation & Baseline Measurement',
            '2.11 Heights and Distances (Trigonometrical Levelling)',
            '2.12 Modern Surveying (Total Station, GPS, GIS & Remote Sensing)'
        ]
    },
    {
        unit: 'Unit III: Engineering Mechanics and Strength of Materials',
        chapters: [
            '3.1 Forces, Equilibrium & Friction',
            '3.2 Centre of Gravity & Moment of Inertia',
            '3.3 Simple Stresses, Strains & Elastic Constants',
            '3.4 Thermal Stresses & Volumetric Strain',
            '3.5 Bending Moment and Shear Force in Beams (SFD & BMD)',
            '3.6 Theory of Simple Bending & Bending Stresses',
            '3.7 Shear Stresses in Beams',
            '3.8 Deflection of Beams',
            '3.9 Torsion of Circular Shafts',
            '3.10 Stresses on Inclined Planes & Principal Stresses',
            '3.11 Theories of Failure',
            '3.12 Analysis of Plane Trusses'
        ]
    },
    {
        unit: 'Unit IV: Structural Analysis',
        chapters: [
            '4.1 Propped Cantilevers & Fixed Beams',
            '4.2 Continuous Beams & Three-Moment Equation',
            '4.3 Slope Deflection Method',
            '4.4 Moment Distribution Method (Hardy Cross)',
            '4.5 Arches & Suspension Cables',
            '4.6 Theory of Columns (Euler & Rankine)',
            '4.7 Moving Loads & Influence Line Diagrams (ILD)',
            '4.8 Matrix Flexibility Method (Force Method)',
            '4.9 Matrix Stiffness Method (Displacement Method)',
            '4.10 Plastic Theory of Structures',
            '4.11 Stability of Retaining Walls & Seismic Analysis'
        ]
    },
    {
        unit: 'Unit V: Geotechnical Engineering',
        chapters: [
            '5.1 Soil Formation, Types & Three-Phase System',
            '5.2 Physical Properties & Index Properties of Soils',
            '5.3 Soil Classification & Field Identification',
            '5.4 Permeability & Seepage Analysis',
            '5.5 Stress Distribution in Soils',
            '5.6 Compaction of Soils',
            '5.7 Consolidation of Soils',
            '5.8 Shear Strength of Soils',
            '5.9 Earth Pressure & Stability of Slopes',
            '5.10 Soil Exploration, Sampling & SPT',
            '5.11 Shallow Foundations & Bearing Capacity',
            '5.12 Pile Foundations',
            '5.13 Soil Stabilization & Ground Improvement'
        ]
    },
    {
        unit: 'Unit VI: Environmental Engineering and Pollution Control',
        chapters: [
            '6.1 Sources of Water & Water Demand',
            '6.2 Physical, Chemical & Biological Characteristics of Water',
            '6.3 Water Conveyance & Hydraulics',
            '6.4 Water Treatment (Sedimentation, Coagulation & Filtration)',
            '6.5 Disinfection, Softening & Desalination',
            '6.6 Water Distribution Systems & Pipe Networks',
            '6.7 Characteristics & Composition of Sewage',
            '6.8 Planning & Design of Sewers & Appurtenances',
            '6.9 Sewage Treatment (Primary & Secondary / ASP)',
            '6.10 Sludge Treatment, Disposal & High-Rise Plumbing',
            '6.11 Storm Water Drainage & Industrial Waste Treatment',
            '6.12 Solid Waste, E-Waste & Air/Noise Pollution Control'
        ]
    },
    {
        unit: 'Unit VII: Design of RC, Prestressed Concrete and Steel Structures',
        chapters: [
            '7.1 Design Philosophies (LSM & WSM)',
            '7.2 Design of Singly & Doubly Reinforced Beams',
            '7.3 Design of Flanged Beams (T-Beams & L-Beams)',
            '7.4 Design for Shear, Bond & Torsion',
            '7.5 Design of Slabs (One-Way, Two-Way & Flat Slabs)',
            '7.6 Design of Compression Members (Columns)',
            '7.7 Design of Footings & Retaining Walls',
            '7.8 Prestressed Concrete Fundamentals & Systems',
            '7.9 Losses of Prestress & Flexural Analysis',
            '7.10 Design of Steel Connections (Bolted & Welded)',
            '7.11 Design of Tension Members',
            '7.12 Design of Compression Members & Column Bases',
            '7.13 Design of Steel Beams, Plate Girders & Gantry Girders',
            '7.14 Roof Trusses & Liquid Storage Structures'
        ]
    },
    {
        unit: 'Unit VIII: Hydraulics and Water Resources Engineering',
        chapters: [
            '8.1 Fluid Properties & Hydrostatics',
            '8.2 Fluid Kinematics & Dynamics (Bernoulli & Continuity)',
            '8.3 Flow Through Pipes & Pipe Losses',
            '8.4 Flow Measurement & Open Channel Flow',
            '8.5 Specific Energy & Hydraulic Jump',
            '8.6 Hydraulic Machines (Pumps & Turbines)',
            '8.7 Precipitation, Runoff & Hydrographs',
            '8.8 Flood Estimation & Flood Routing',
            '8.9 Soil-Plant-Water Relationship & Crop Water Requirements',
            '8.10 Canal Design (Lacey’s & Kennedy’s Theories)',
            '8.11 Diversion Headworks & Cross Drainage Works',
            '8.12 Water Resources Planning in TN, Water Logging & Reclamation'
        ]
    },
    {
        unit: 'Unit IX: Urban and Transportation Engineering',
        chapters: [
            '9.1 Highway Planning, Alignment & Urban Transportation',
            '9.2 Highway Geometric Design: Cross-Section & Sight Distances',
            '9.3 Horizontal & Vertical Alignment (Super-elevation)',
            '9.4 Pavement Materials & Testing',
            '9.5 Design & Construction of Flexible Pavements',
            '9.6 Design & Construction of Rigid Pavements',
            '9.7 Pavement Distress, Maintenance & Drainage',
            '9.8 Railway Track & Permanent Way Components',
            '9.9 Geometric Design of Railway Track',
            '9.10 Railway Signalling, Interlocking & Train Control',
            '9.11 Airport Planning, Runways & Terminal Buildings',
            '9.12 Docks, Harbours & Breakwaters'
        ]
    },
    {
        unit: 'Unit X: Project Management and Estimation',
        chapters: [
            '10.1 Types of Estimates & Approximate Estimating',
            '10.2 Detailed Quantity Estimation',
            '10.3 Analysis of Rates & Technical Specifications',
            '10.4 Building Valuation & Depreciation',
            '10.5 Construction Planning, Scheduling & Organization',
            '10.6 Network Analysis: CPM (Critical Path Method)',
            '10.7 Network Analysis: PERT (Program Evaluation and Review Technique)',
            '10.8 Project Crashing & Cost Optimization',
            '10.9 Construction Equipment, Quality Control & Inspection',
            '10.10 Contracts, Tenders & E-Tendering',
            '10.11 Contract Law, Arbitration & Dispute Resolution'
        ]
    }
];

async function main() {
    console.log('🚀 Creating / Updating 10 Parent Units and 121 Child Chapters in DB...');

    let createdParents = 0;
    let createdChildren = 0;

    for (const group of SYLLABUS_TAXONOMY) {
        // 1. Create or Find Parent Subject
        let parentSub = await prisma.subjects.findFirst({
            where: {
                name: group.unit,
                institute_id: INSTITUTE_ID
            }
        });

        if (!parentSub) {
            parentSub = await prisma.subjects.create({
                data: {
                    name: group.unit,
                    parent_id: null,
                    institute_id: INSTITUTE_ID
                }
            });
            console.log(`✨ Created Parent Unit: "${parentSub.name}" (ID: ${parentSub.id})`);
            createdParents++;
        } else {
            console.log(`ℹ️ Parent Unit exists: "${parentSub.name}" (ID: ${parentSub.id})`);
        }

        // 2. Create or Find Child Chapters
        for (const chapName of group.chapters) {
            let childSub = await prisma.subjects.findFirst({
                where: {
                    name: chapName,
                    institute_id: INSTITUTE_ID
                }
            });

            if (!childSub) {
                childSub = await prisma.subjects.create({
                    data: {
                        name: chapName,
                        parent_id: parentSub.id,
                        institute_id: INSTITUTE_ID
                    }
                });
                createdChildren++;
            } else if (childSub.parent_id !== parentSub.id) {
                await prisma.subjects.update({
                    where: { id: childSub.id },
                    data: { parent_id: parentSub.id }
                });
            }
        }
    }

    console.log(`\n🎉 Taxonomy Setup Complete!`);
    console.log(`- Parent Units: ${SYLLABUS_TAXONOMY.length} (New created: ${createdParents})`);
    console.log(`- Child Chapters: 121 (New created: ${createdChildren})`);
}

main().catch(console.error).finally(() => prisma.$disconnect());
