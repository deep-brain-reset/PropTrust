export interface NeighborhoodInfo {
  slug: string
  name: string
  city: string
  summary: string
  highlights: string[]
}

export const CABA_NEIGHBORHOODS: NeighborhoodInfo[] = [
  {
    slug: 'palermo',
    name: 'Palermo',
    city: 'CABA',
    summary: 'El barrio más extenso y demandado de CABA, con oferta diversa en Palermo Soho, Hollywood, Botánico y Chico.',
    highlights: ['Alta demanda de alquiler y venta', 'Conectividad Subte D y Metrobus', 'Parques y polo gastronómico'],
  },
  {
    slug: 'recoleta',
    name: 'Recoleta',
    city: 'CABA',
    summary: 'Edificios clásicos de categoría, departamentos amplios y alta liquidez para vivienda e inversión.',
    highlights: ['Arquitectura tradicional', 'Proximidad a facultades y salud', 'Subte H y D'],
  },
  {
    slug: 'belgrano',
    name: 'Belgrano',
    city: 'CABA',
    summary: 'Zona residencial consolidada con torres modernas, colegios y fuerte actividad comercial sobre Av. Cabildo.',
    highlights: ['Corredor Cabildo y Libertador', 'Subte D y Tren Mitre', 'Alta retención familiar'],
  },
  {
    slug: 'caballito',
    name: 'Caballito',
    city: 'CABA',
    summary: 'Centro geográfico de Buenos Aires con excelente relación m²/precio, parques y conectividad transversal.',
    highlights: ['Parque Rivadavia y Centenario', 'Subte A, E y Tren Sarmiento', 'Fuerte demanda de 2 y 3 ambientes'],
  },
  {
    slug: 'villa-crespo',
    name: 'Villa Crespo',
    city: 'CABA',
    summary: 'Barrio en transformación con PHs reciclados, edificios a estrenar y cercanía inmediata a Palermo.',
    highlights: ['Subte B y Av. Corrientes', 'PHs con patio muy buscados', 'Ticket competitivo frente a Palermo'],
  },
  {
    slug: 'nunez',
    name: 'Núñez',
    city: 'CABA',
    summary: 'Perfil residencial tranquilo cerca del río, parques costeros y desarrollos modernos sobre Av. del Libertador.',
    highlights: ['Entorno verde y deportivo', 'Tren Mitre y Metrobus Norte', 'Emprendimientos nuevos'],
  },
  {
    slug: 'almagro',
    name: 'Almagro',
    city: 'CABA',
    summary: 'Conectividad céntrica, oferta accesible de departamentos y fuerte presencia universitaria y sanitaria.',
    highlights: ['Subte A y B', 'Rentabilidad de alquiler estable', 'Mix residencial y comercial'],
  },
  {
    slug: 'colegiales',
    name: 'Colegiales',
    city: 'CABA',
    summary: 'Calles arboladas, escala barrial y departamentos modernos entre Belgrano, Chacarita y Palermo.',
    highlights: ['Perfil residencial tranquilo', 'Tren Mitre y cercanía Subte D', 'Alta demanda de jóvenes profesionales'],
  },
  {
    slug: 'flores',
    name: 'Flores',
    city: 'CABA',
    summary: 'Barrio tradicional con amplia oferta familiar, casas, PHs y fuerte eje comercial sobre Av. Rivadavia.',
    highlights: ['Subte A y Tren Sarmiento', 'Unidades familiares amplias', 'Acceso a autopista 25 de Mayo'],
  },
  {
    slug: 'puerto-madero',
    name: 'Puerto Madero',
    city: 'CABA',
    summary: 'Torres premium con amenities completos, seguridad 24 hs y cercanía al distrito corporativo.',
    highlights: ['Segmento premium y corporativo', 'Reserva Ecológica y diques', 'Alta demanda temporaria'],
  },
  {
    slug: 'san-telmo',
    name: 'San Telmo',
    city: 'CABA',
    summary: 'Casco histórico con propiedades de época, lofts reciclados y fuerte atractivo turístico y temporario.',
    highlights: ['Patrimonio arquitectónico', 'Demanda de alquiler temporario', 'Cercanía al microcentro'],
  },
  {
    slug: 'villa-urquiza',
    name: 'Villa Urquiza',
    city: 'CABA',
    summary: 'Uno de los barrios con mayor crecimiento de obra nueva en CABA, impulsado por el Subte B.',
    highlights: ['Subte B y Tren Mitre', 'Edificios modernos con amenities', 'Entorno residencial seguro'],
  },
]

export function slugifyNeighborhood(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function findNeighborhoodBySlug(slug: string): NeighborhoodInfo | undefined {
  return CABA_NEIGHBORHOODS.find((n) => n.slug === slug)
}
