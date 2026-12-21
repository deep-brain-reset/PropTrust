import fs from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { doc, getDoc, getDocs, limit, query, collection, setDoc, updateDoc, where } from 'firebase/firestore'
import { getBytes, ref as storageRef, uploadString } from 'firebase/storage'

const PROJECT_ID = 'demo-proptrust'
let testEnv: RulesTestEnvironment

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      host: '127.0.0.1',
      port: 8080,
      rules: fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8'),
    },
    storage: {
      host: '127.0.0.1',
      port: 9199,
      rules: fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8'),
    },
  })
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await testEnv.clearStorage()

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'users', 'owner1'), {
      id: 'owner1',
      email: 'owner1@test.ar',
      displayName: 'Owner Uno',
      role: 'OWNER',
      onboardingCompleted: true,
      plan: 'owner_free',
      subscriptionStatus: 'none',
      founderStatus: 'none',
    })
    await setDoc(doc(db, 'users', 'buyer1'), {
      id: 'buyer1',
      email: 'buyer1@test.ar',
      displayName: 'Buyer Uno',
      role: 'BUYER',
      onboardingCompleted: true,
      plan: 'owner_free',
      subscriptionStatus: 'none',
      founderStatus: 'none',
    })
    await setDoc(doc(db, 'users', 'agent1'), {
      id: 'agent1',
      email: 'agent1@test.ar',
      displayName: 'Agente Uno',
      role: 'AGENT',
      onboardingCompleted: true,
      plan: 'owner_free',
      subscriptionStatus: 'none',
      founderStatus: 'none',
    })
    await setDoc(doc(db, 'users', 'agencyOwner'), {
      id: 'agencyOwner',
      email: 'agency@test.ar',
      displayName: 'Inmobiliaria Uno',
      role: 'AGENCY',
      onboardingCompleted: true,
      plan: 'agency_pro',
      subscriptionStatus: 'authorized',
      founderStatus: 'none',
    })
    await setDoc(doc(db, 'agencies', 'ag1'), {
      ownerId: 'agencyOwner',
      name: 'Inmobiliaria Uno',
      memberIds: ['agencyOwner', 'agent1'],
      city: 'CABA',
    })
    await setDoc(doc(db, 'properties', 'prop1'), {
      ownerId: 'owner1',
      agencyId: null,
      title: 'Depto 3 amb Palermo',
      description: 'Muy luminoso con balcón al frente.',
      operation: 'sale',
      status: 'published',
      currency: 'USD',
      price: 135000,
      neighborhood: 'Palermo',
      neighborhoodSlug: 'palermo',
      city: 'CABA',
      publicZoneLabel: 'Palermo Soho, CABA',
      rooms: 3,
      bedrooms: 2,
      bathrooms: 1,
      areaM2: 68,
      expenses: 90000,
      propertyType: 'Departamento',
      amenities: ['Balcón'],
      acceptsAgencyProposals: true,
      imageUrls: [],
      propertyScore: 80,
      propertyScoreVersion: 'property-score-v1',
      verified: false,
      featured: false,
    })
    await setDoc(doc(db, 'propertyPrivate', 'prop1'), {
      propertyId: 'prop1',
      ownerId: 'owner1',
      agencyId: null,
      exactAddress: 'Av. Santa Fe 3450',
      floorUnit: '4B',
      ownerPhone: '+54 9 11 5555-1111',
      privateNotes: 'Llaves en portería',
    })
    await setDoc(doc(db, 'properties', 'draft1'), {
      ownerId: 'owner1',
      agencyId: null,
      title: 'Borrador privado',
      description: 'Aún sin publicar.',
      operation: 'sale',
      status: 'draft',
      currency: 'USD',
      price: 110000,
      neighborhood: 'Caballito',
      city: 'CABA',
      rooms: 2,
      bedrooms: 1,
      bathrooms: 1,
      areaM2: 45,
      propertyType: 'Departamento',
      amenities: [],
      acceptsAgencyProposals: false,
      imageUrls: [],
      propertyScore: null,
      propertyScoreVersion: null,
      verified: false,
      featured: false,
    })
    await setDoc(doc(db, 'professionals', 'agent1'), {
      userId: 'agent1',
      displayName: 'Agente Uno',
      professionalType: 'AGENT',
      bio: 'Corredor en CABA',
      city: 'CABA',
      neighborhoods: ['Palermo'],
      licenseNumber: 'CUCICBA-9999',
      licenseJurisdiction: 'CABA',
      verificationStatus: 'verified',
      verifiedTransactions: 2,
      reviewCount: 0,
      ratingAverage: null,
      responseRate: null,
      averageResponseMinutes: null,
      trustScore: 63,
      founderEligible: false,
    })
  })
})

afterAll(async () => {
  await testEnv.cleanup()
})

describe('Firestore Security Rules Hardening', () => {
  it('separates public property listing from private exact address', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(getDoc(doc(anonDb, 'properties', 'prop1')))
    await assertFails(getDoc(doc(anonDb, 'propertyPrivate', 'prop1')))
    await assertFails(getDoc(doc(anonDb, 'properties', 'draft1')))

    const buyerDb = testEnv.authenticatedContext('buyer1').firestore()
    await assertFails(getDoc(doc(buyerDb, 'propertyPrivate', 'prop1')))

    const ownerDb = testEnv.authenticatedContext('owner1').firestore()
    await assertSucceeds(getDoc(doc(ownerDb, 'propertyPrivate', 'prop1')))
  })

  it('blocks storing exact address inside public properties collection', async () => {
    const ownerDb = testEnv.authenticatedContext('owner1').firestore()
    await assertFails(
      setDoc(doc(ownerDb, 'properties', 'bad-prop'), {
        ownerId: 'owner1',
        title: 'Depto con direccion filtrada',
        description: 'No deberia pasar',
        operation: 'sale',
        status: 'published',
        currency: 'USD',
        price: 100000,
        neighborhood: 'Palermo',
        city: 'CABA',
        address: 'Calle Falsa 123',
        rooms: 2,
        bedrooms: 1,
        bathrooms: 1,
        areaM2: 45,
        propertyType: 'Departamento',
        amenities: [],
        acceptsAgencyProposals: false,
        imageUrls: [],
        propertyScore: null,
      }),
    )
  })

  it('blocks tampering with ownerId, propertyScore, verified, and featured', async () => {
    const ownerDb = testEnv.authenticatedContext('owner1').firestore()
    await assertFails(updateDoc(doc(ownerDb, 'properties', 'prop1'), { ownerId: 'buyer1' }))
    await assertFails(updateDoc(doc(ownerDb, 'properties', 'prop1'), { propertyScore: 99 }))
    await assertFails(updateDoc(doc(ownerDb, 'properties', 'prop1'), { verified: true }))
    await assertFails(updateDoc(doc(ownerDb, 'properties', 'prop1'), { featured: true }))
    await assertSucceeds(updateDoc(doc(ownerDb, 'properties', 'prop1'), { price: 132000 }))
  })

  it('blocks self-assignment of ADMIN/SUPER_ADMIN, post-onboarding role switch, and billing tampering', async () => {
    const hackerDb = testEnv.authenticatedContext('hacker1').firestore()
    await assertFails(
      setDoc(doc(hackerDb, 'users', 'hacker1'), {
        id: 'hacker1',
        email: 'hacker@test.ar',
        displayName: 'Hacker',
        role: 'SUPER_ADMIN',
      }),
    )

    const buyerDb = testEnv.authenticatedContext('buyer1').firestore()
    await assertFails(updateDoc(doc(buyerDb, 'users', 'buyer1'), { role: 'AGENCY' }))
    await assertFails(updateDoc(doc(buyerDb, 'users', 'buyer1'), { plan: 'agency_enterprise' }))
    await assertFails(updateDoc(doc(buyerDb, 'users', 'buyer1'), { subscriptionStatus: 'authorized' }))
    await assertFails(setDoc(doc(buyerDb, 'subscriptions', 'fake-sub'), { userId: 'buyer1', status: 'authorized' }))
    await assertFails(setDoc(doc(buyerDb, 'auditLogs', 'fake-log'), { action: 'spoof' }))
  })

  it('enforces query limit cap on public property listings', async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(getDocs(query(collection(anonDb, 'properties'), where('status', '==', 'published'), limit(24))))
    await assertFails(getDocs(query(collection(anonDb, 'properties'), where('status', '==', 'published'), limit(100))))
  })

  it('prevents self-reviews and duplicate reviews with deterministic IDs', async () => {
    const agentDb = testEnv.authenticatedContext('agent1').firestore()
    await assertFails(
      setDoc(doc(agentDb, 'reviews', 'prof_agent1_agent1'), {
        professionalId: 'agent1',
        authorId: 'agent1',
        authorName: 'Agente Uno',
        rating: 5,
        comment: 'Excelente servicio propio',
        verifiedTransaction: false,
        status: 'published',
      }),
    )

    const buyerDb = testEnv.authenticatedContext('buyer1').firestore()
    await assertSucceeds(
      setDoc(doc(buyerDb, 'reviews', 'prof_agent1_buyer1'), {
        professionalId: 'agent1',
        authorId: 'buyer1',
        authorName: 'Buyer Uno',
        rating: 5,
        comment: 'Muy buena atención y transparencia en toda la visita.',
        verifiedTransaction: false,
        status: 'published',
      }),
    )
    // Updating/overwriting the same deterministic review is denied to non-admins
    await assertFails(
      updateDoc(doc(buyerDb, 'reviews', 'prof_agent1_buyer1'), {
        comment: 'Intento de duplicado o alteración.',
      }),
    )
  })

  it('enforces agency isolation on agencies collection', async () => {
    const outsiderDb = testEnv.authenticatedContext('buyer1').firestore()
    await assertFails(getDoc(doc(outsiderDb, 'agencies', 'ag1')))

    const memberDb = testEnv.authenticatedContext('agent1').firestore()
    await assertSucceeds(getDoc(doc(memberDb, 'agencies', 'ag1')))
  })
})

describe('Firebase Storage Security Rules Hardening', () => {
  it('blocks public read of draft property images and verification docs, and blocks SVG XSS uploads', async () => {
    const ownerStorage = testEnv.authenticatedContext('owner1').storage()
    const anonStorage = testEnv.unauthenticatedContext().storage()
    const adminStorage = testEnv
      .authenticatedContext('martin-admin', { role: 'SUPER_ADMIN', email_verified: true })
      .storage()

    // Owner can upload valid JPEG to private drafts folder
    const draftPath = 'properties/drafts/owner1/draft1/01.jpg'
    await assertSucceeds(uploadString(storageRef(ownerStorage, draftPath), 'fake-jpg-bytes', 'raw', { contentType: 'image/jpeg' }))
    // Public CANNOT read draft photo; owner CAN
    await assertFails(getBytes(storageRef(anonStorage, draftPath)))
    await assertSucceeds(getBytes(storageRef(ownerStorage, draftPath)))

    // Owner CANNOT upload SVG (XSS protection)
    await assertFails(
      uploadString(storageRef(ownerStorage, 'properties/public/owner1/prop1/xss.svg'), '<svg></svg>', 'raw', {
        contentType: 'image/svg+xml',
      }),
    )

    // Verification matrícula PDF: owner uploads, anon CANNOT read, verified SUPER_ADMIN CAN read
    const verifPath = 'verifications/owner1/matricula.pdf'
    await assertSucceeds(
      uploadString(storageRef(ownerStorage, verifPath), '%PDF-1.4', 'raw', { contentType: 'application/pdf' }),
    )
    await assertFails(getBytes(storageRef(anonStorage, verifPath)))
    await assertSucceeds(getBytes(storageRef(adminStorage, verifPath)))
  })
})
