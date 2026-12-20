import type { PageBlock, PageBlockStyle, PageBlockType } from '../../types';

export interface BlockCatalogItem {
  type: PageBlockType;
  label: string;
  description: string;
  category: 'Core' | 'School' | 'Media' | 'Utility';
}

export const BLOCK_CATALOG: BlockCatalogItem[] = [
  { type: 'hero', label: 'Hero Banner', description: 'Full-width header with headline, CTA & photo', category: 'Core' },
  { type: 'about', label: 'About Section', description: 'Mission text & key school value bullets', category: 'School' },
  { type: 'image-text', label: 'Image + Text Split', description: 'Two-column photo & narrative layout', category: 'Core' },
  { type: 'principal', label: "Principal's Message", description: 'Portrait, quote & leadership note', category: 'School' },
  { type: 'stats', label: 'Stats Counter', description: 'Four highlight metrics bar', category: 'School' },
  { type: 'news-feed', label: 'News Feed Widget', description: 'Live published school announcements', category: 'School' },
  { type: 'gallery', label: 'Media Gallery Grid', description: 'Responsive campus photo/video showcase', category: 'Media' },
  { type: 'faculty', label: 'Faculty Cards', description: 'Educator profiles with qualifications', category: 'School' },
  { type: 'testimonials', label: 'Testimonials', description: 'Parent & alumni quotes grid', category: 'School' },
  { type: 'cta', label: 'CTA Banner', description: 'Bold call-to-action strip for admissions', category: 'Core' },
  { type: 'spacer', label: 'Spacer / Divider', description: 'Vertical breathing room or gold rule', category: 'Utility' },
  { type: 'contact', label: 'Contact Map / Form', description: 'Campus address, timings & inquiry form', category: 'Utility' },
];

const BASE_STYLE: PageBlockStyle = {
  fontFamily: 'Inter',
  fontSize: '16px',
  fontWeight: '400',
  textColor: '#1E293B',
  backgroundColor: '#FFFFFF',
  paddingY: 36,
  paddingX: 32,
  marginY: 14,
  borderRadius: 16,
  shadow: 'sm',
  alignment: 'left',
};

export function createBlockInstance(type: PageBlockType, customImage?: string): PageBlock {
  const id = `blk-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const visibility = { desktop: true, tablet: true, mobile: true };

  switch (type) {
    case 'hero':
      return {
        id,
        type,
        name: 'Hero Banner',
        hidden: false,
        visibility,
        content: {
          eyebrow: 'CHRIST MISSION SCHOOL · PURNEA',
          heading: 'Moulding Lives With Values And Vision',
          subheading:
            'Quality English-medium education rooted in character, compassion, and academic excellence.',
          ctaLabel: 'Apply for Admission',
          ctaHref: '/admissions.html',
          secondaryCtaLabel: 'Learn More',
          secondaryCtaHref: '/about-us.html',
          imageUrl: customImage || '/assets/cms-students-hero.png',
        },
        style: {
          ...BASE_STYLE,
          fontFamily: 'Cormorant Garamond',
          fontSize: '40px',
          fontWeight: '700',
          textColor: '#FFFFFF',
          backgroundColor: '#1E3A5F',
          backgroundGradient: 'linear-gradient(135deg, #1E3A5F 0%, #10233D 100%)',
          paddingY: 52,
          paddingX: 36,
          shadow: 'md',
        },
      };

    case 'about':
      return {
        id,
        type,
        name: 'About Section',
        hidden: false,
        visibility,
        content: {
          eyebrow: 'OUR HERITAGE',
          heading: 'Holistic Education for Every Child',
          body: 'We nurture curiosity, discipline, and servant leadership in a joyful, safe campus environment across Purnea district.',
          highlights: [
            'Value-anchored holistic curriculum',
            'Dedicated & caring teaching faculty',
            'Safe campus in Mirganj, Purnea',
          ],
        },
        style: { ...BASE_STYLE, backgroundColor: '#F8FAFC' },
      };

    case 'image-text':
      return {
        id,
        type,
        name: 'Image + Text Split',
        hidden: false,
        visibility,
        content: {
          eyebrow: 'CAMPUS SPOTLIGHT',
          heading: 'Joyful Discovery in Every Classroom',
          body: 'Our classrooms combine structured foundational literacy, STEM hands-on projects, and individual mentoring.',
          ctaLabel: 'Explore Academics',
          ctaHref: '/academics.html',
          imageUrl: customImage || '/assets/cms-admission-classroom.png',
          videoUrl: '',
          imagePosition: 'right',
        },
        style: { ...BASE_STYLE },
      };

    case 'principal':
      return {
        id,
        type,
        name: "Principal's Message",
        hidden: false,
        visibility,
        content: {
          eyebrow: 'FROM THE PRINCIPAL’S DESK',
          heading: 'Educating the Heart and Mind Together',
          body: 'Every child who walks through the gates of Christ Mission School carries immense God-given potential. Together with parents, we guide them toward integrity and excellence.',
          authorName: 'Rev. Thomas Mathew',
          authorRole: 'Principal, Christ Mission School',
          imageUrl: customImage || '/assets/about-us-principal.png',
        },
        style: { ...BASE_STYLE, backgroundColor: '#FDF8E7' },
      };

    case 'stats':
      return {
        id,
        type,
        name: 'Stats Counter',
        hidden: false,
        visibility,
        content: {
          heading: 'Christ Mission School by the Numbers',
          items: [
            { value: '650+', label: 'Happy Students' },
            { value: '35+', label: 'Qualified Teachers' },
            { value: '15+', label: 'Years of Impact' },
            { value: 'Nursery–8', label: 'Grades Offered' },
          ],
        },
        style: { ...BASE_STYLE, alignment: 'center' },
      };

    case 'news-feed':
      return {
        id,
        type,
        name: 'News Feed Widget',
        hidden: false,
        visibility,
        content: {
          heading: 'Latest News & School Circulars',
          subheading: 'Automatically synced from News & Announcements Manager.',
          maxItems: 3,
        },
        style: { ...BASE_STYLE },
      };

    case 'gallery':
      return {
        id,
        type,
        name: 'Media Gallery Grid',
        hidden: false,
        visibility,
        content: {
          heading: 'Campus Gallery',
          subheading: 'Highlights from classrooms, sports fields, and annual celebrations.',
          columns: 3,
          images: [
            { url: customImage || '/assets/campus-real-hero.jpg', caption: 'Main School Campus' },
            { url: '/assets/life-at-cms-sports.png', caption: 'Annual Sports Day' },
            { url: '/assets/life-at-cms-activities.png', caption: 'Cultural Activities' },
          ],
        },
        style: { ...BASE_STYLE },
      };

    case 'faculty':
      return {
        id,
        type,
        name: 'Faculty Cards',
        hidden: false,
        visibility,
        content: {
          heading: 'Our Dedicated Faculty',
          members: [
            { name: 'Mrs. Rebecca Joseph', role: 'Kindergarten Head', qualification: 'M.A, Montessori', imageUrl: '/assets/careers-join-mentoring.png' },
            { name: 'Mr. David Kerketta', role: 'Mathematics & Science', qualification: 'M.Sc, B.Ed', imageUrl: '/assets/about-us-principal.png' },
            { name: 'Ms. Priya Kumari', role: 'English & Arts', qualification: 'M.A, B.Ed', imageUrl: '/assets/cms-admission-classroom.png' },
          ],
        },
        style: { ...BASE_STYLE, alignment: 'center', backgroundColor: '#F8FAFC' },
      };

    case 'testimonials':
      return {
        id,
        type,
        name: 'Testimonials',
        hidden: false,
        visibility,
        content: {
          heading: 'Voices from Our Parent Community',
          items: [
            {
              quote: 'Christ Mission School gave my daughter confidence, strong English skills, and wonderful values.',
              author: 'Rajesh Sharma',
              role: 'Parent · Class 5',
            },
            {
              quote: 'Warm teachers, affordable fees, and genuine care for every student.',
              author: 'Martha Tigga',
              role: 'Parent · Nursery',
            },
          ],
        },
        style: { ...BASE_STYLE },
      };

    case 'cta':
      return {
        id,
        type,
        name: 'CTA Banner',
        hidden: false,
        visibility,
        content: {
          heading: 'Begin Your Child’s Journey at Christ Mission School',
          subheading: 'Admissions open for Nursery through Class 8 for Session 2026–27.',
          ctaLabel: 'Enroll Now',
          ctaHref: '/admissions.html',
        },
        style: {
          ...BASE_STYLE,
          fontFamily: 'Cormorant Garamond',
          fontSize: '32px',
          fontWeight: '700',
          textColor: '#FFFFFF',
          backgroundColor: '#1E3A5F',
          backgroundGradient: 'linear-gradient(120deg, #1E3A5F 0%, #2B4F7E 100%)',
          alignment: 'center',
          shadow: 'md',
        },
      };

    case 'spacer':
      return {
        id,
        type,
        name: 'Spacer / Divider',
        hidden: false,
        visibility,
        content: {
          height: 36,
          showDivider: true,
          dividerColor: '#D4AF37',
        },
        style: {
          ...BASE_STYLE,
          backgroundColor: 'transparent',
          paddingY: 12,
          paddingX: 0,
          marginY: 4,
          shadow: 'none',
        },
      };

    case 'contact':
      return {
        id,
        type,
        name: 'Contact Map / Form',
        hidden: false,
        visibility,
        content: {
          heading: 'Visit India Mission Campus',
          address: 'India Mission Campus, Mirganj, Purnea, Bihar – 854304',
          phone: '+91 77829 54214 · +91 87893 82907',
          email: 'cmsmirganj@gmail.com',
          hours: 'Monday – Saturday · 8:00 AM – 2:30 PM',
          showForm: true,
        },
        style: { ...BASE_STYLE },
      };
  }
}
