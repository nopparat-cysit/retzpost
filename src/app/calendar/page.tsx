'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import Link from 'next/link';
import { 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  Calendar as CalendarIcon, 
  Plus, 
  Filter, 
  ExternalLink,
  Flame,
  Search,
  Sparkles,
  TrendingUp,
  LayoutGrid,
  CalendarDays,
  List,
  Eye,
  ThumbsUp,
  MessageSquare,
  Share2,
  Copy,
  Check,
  Edit3,
  X,
  Smartphone,
  Link2,
  CheckCircle2,
  ArrowRight,
  Layers,
  Building2,
  SlidersHorizontal,
  RefreshCw,
  Zap,
  Globe,
  Radio,
  BarChart3
} from 'lucide-react';
import { Masthead } from '@/components/ui/masthead';
import { useTranslation } from '@/modules/i18n/i18n-context';
import { getCurrentUser, subscribeToAuthChange } from '@/modules/auth/auth-service';
import { BANGKOK_TIME_ZONE, formatUtcToWallTime, nextBangkokSchedule } from '@/modules/scheduler/timezone';
import { Sticker } from '@/components/ui/sticker';
import { CustomDatePicker } from '@/components/ui/custom-date-picker';
import { CustomTimePicker, formatTimeOutput, parseTimeString } from '@/components/ui/custom-time-picker';
import { CustomDropdown } from '@/components/ui/custom-dropdown';
import { SmartFilterBar } from '@/components/ui/smart-filter-bar';
import { 
  getActiveWorkspaceId, 
  setActiveWorkspaceId, 
  subscribeToActiveWorkspace, 
  toCalendarWorkspaceId, 
  toStandardWorkspaceId 
} from '@/modules/workspaces/active-workspace';
import { 
  isMockDataCleared, 
  clearAllMockData, 
  loadSampleMockData, 
  subscribeToMockDataChange 
} from '@/modules/data/mock-data-manager';
import { EditorialEmptyState } from '@/components/ui/editorial-empty-state';
import { 
  SocialPlatformIcon, 
  SocialMediaLiveButton, 
  FacebookLogo, 
  InstagramLogo, 
  InstagramStoryLogo, 
  YouTubeLogo, 
  TikTokLogo, 
  LineLogo, 
  WebsiteLogo 
} from '@/components/ui/social-icons';

export type PostFormat = 'FEED_POST' | 'STORY' | 'VIDEO_REEL';
export type PlatformType = 'FACEBOOK' | 'INSTAGRAM' | 'YOUTUBE' | 'TIKTOK';
export type WorkspaceType = 'ALL' | 'CAPITAL_ONE' | 'ACME_CREATOR' | 'RETZPOST' | 'COFFEE_CRAFT';
export type ViewMode = 'MONTH' | 'WEEK' | 'AGENDA';

export interface CalendarEventItem {
  id: string;
  dayOfMonth: number;
  dateStr: string; // YYYY-MM-DD
  timeStr: string;
  hour: number; // e.g. 8.5 for 08:30
  title: string;
  platform: PlatformType;
  format: PostFormat;
  workspace: 'CAPITAL_ONE' | 'ACME_CREATOR' | 'RETZPOST' | 'COFFEE_CRAFT';
  workspaceName: string;
  handle: string;
  durationOrPhotos: string;
  status: 'SCHEDULED' | 'PUBLISHED' | 'DRAFT';
  caption: string;
  captionEn?: string;
  liveUrl?: string;
  websiteUrl?: string;
  storyLinkUrl?: string;
  storyLinkText?: string;
  previewImage?: string;
  isPeakHour?: boolean;
  peakLabel?: string;
  metrics?: {
    views: number;
    likes: number;
    comments: number;
    shares: number;
    clicks?: number;
    engagementRate: string;
  };
  aiForecast?: {
    predictedReach: string;
    peakMatchScore: number;
    synergyScore: string;
  };
}

const WORKSPACE_CONFIG: Record<string, { name: string; sticker: string; color: string }> = {
  MAIN_STUDIO: { name: 'Main Studio', sticker: 'ws-software', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  CREATOR_HUB: { name: 'Creator Hub', sticker: 'ws-creator', color: 'bg-purple-50 text-purple-800 border-purple-200' },
  SOFTWARE_DEV: { name: 'Tech & Product Studio', sticker: 'ws-software', color: 'bg-blue-50 text-blue-800 border-blue-200' },
  BRAND_LIFESTYLE: { name: 'Lifestyle & Brand', sticker: 'ws-cafe', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  // Backward compatibility aliases
  CAPITAL_ONE: { name: 'Main Studio', sticker: 'ws-software', color: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  ACME_CREATOR: { name: 'Creator Hub', sticker: 'ws-creator', color: 'bg-purple-50 text-purple-800 border-purple-200' },
  RETZPOST: { name: 'Tech & Product Studio', sticker: 'ws-software', color: 'bg-blue-50 text-blue-800 border-blue-200' },
  COFFEE_CRAFT: { name: 'Lifestyle & Brand', sticker: 'ws-cafe', color: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const SAMPLE_EVENTS: CalendarEventItem[] = [
  {
    id: 'ev-c1-1',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '08:30 AM',
    hour: 8.5,
    title: 'Studio Lighting Masterclass: 4K Documentary Setup Guide',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'CAPITAL_ONE',
    workspaceName: 'Main Studio',
    handle: 'Official Brand Page',
    durationOrPhotos: 'Album (6 Photos)',
    status: 'PUBLISHED',
    caption: 'สรุป 5 เทคนิคจัดแสงสตูดิโอให้ภาพออกมาคมชัดระดับ 4K สำหรับคลิปแนวสารคดีและสัมภาษณ์เชิงลึก พร้อมแผนผัง 3-Point Lighting ให้ดาวน์โหลด! #CreatorStudio #VideoProduction',
    captionEn: '5 studio lighting techniques for crisp 4K documentary and deep-dive interview visuals, complete with downloadable 3-Point Lighting diagram! #CreatorStudio #VideoProduction',
    liveUrl: 'https://www.facebook.com/officialbrand/posts/991283',
    websiteUrl: 'https://retzpost.io/masterclass/lighting',
    previewImage: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Morning Executive Peak',
    metrics: {
      views: 14820,
      likes: 1240,
      comments: 86,
      shares: 412,
      clicks: 890,
      engagementRate: '5.2%',
    },
  },
  {
    id: 'ev-c1-2',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '08:45 AM',
    hour: 8.75,
    title: 'Behind the Scenes: Bangkok Editorial Suite Tour',
    platform: 'INSTAGRAM',
    format: 'STORY',
    workspace: 'CAPITAL_ONE',
    workspaceName: 'Main Studio',
    handle: '@brand.official',
    durationOrPhotos: '24h Story + Link Sticker',
    status: 'PUBLISHED',
    caption: 'Swipe up to watch the full 4K behind-the-scenes walkthrough of our Bangkok studio editing suite.',
    liveUrl: 'https://www.instagram.com/stories/brand.official/348910283/',
    websiteUrl: 'https://retzpost.io/behind-the-scenes',
    storyLinkUrl: 'https://retzpost.io/behind-the-scenes/studio-tour',
    storyLinkText: 'Watch Studio Tour 4K',
    previewImage: 'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Morning Executive Peak',
    metrics: {
      views: 9420,
      likes: 830,
      comments: 34,
      shares: 198,
      clicks: 642,
      engagementRate: '7.1%',
    },
  },
  {
    id: 'ev-acme-1',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '09:00 AM',
    hour: 9.0,
    title: '3 Hooks That Stop the Scroll in 2026',
    platform: 'INSTAGRAM',
    format: 'FEED_POST',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: '@creator_official',
    durationOrPhotos: '3-Slide Carousel',
    status: 'SCHEDULED',
    caption: 'Stop losing 80% of your audience in the first 2 seconds. Here are 3 counter-intuitive retention hooks we tested across 4M views this month: 1) Negative curiosity 2) The contrast frame 3) The instant proof. Save this post! #CreatorEconomy #VideoHooks #Retention',
    previewImage: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Weekend Morning Creator Peak',
    aiForecast: {
      predictedReach: '32,000 - 45,000',
      peakMatchScore: 98,
      synergyScore: '+28% Feed & Reel Pairing',
    },
  },
  {
    id: 'ev-acme-2',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '09:00 AM',
    hour: 9.0,
    title: '3 Hooks That Stop the Scroll in 2026 (Shorts Cut)',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: '@CreatorStudioOfficial',
    durationOrPhotos: '00:45 (9:16)',
    status: 'SCHEDULED',
    caption: 'How to hook viewers in 1.8 seconds flat. Full breakdown on Creator Studio! #Shorts #CreatorTips',
    previewImage: 'https://images.unsplash.com/photo-1574717024653-61fd2cf4d44d?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Weekend Morning Creator Peak',
    aiForecast: {
      predictedReach: '60,000 - 90,000',
      peakMatchScore: 96,
      synergyScore: 'Cross-platform Syndicate',
    },
  },
  {
    id: 'ev-acme-3',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '10:30 AM',
    hour: 10.5,
    title: 'Live Workshop Behind the Scenes Flash',
    platform: 'INSTAGRAM',
    format: 'STORY',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: '@creator_official',
    durationOrPhotos: '24h Story + Link Sticker',
    status: 'SCHEDULED',
    caption: 'Pre-show soundcheck for the Masterclass! Tap the sticker to claim one of the 15 remaining live workshop passes.',
    storyLinkUrl: 'https://creatorhub.io/masterclass-live',
    storyLinkText: 'Get Workshop Pass',
    previewImage: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '12,000 - 18,000',
      peakMatchScore: 91,
      synergyScore: 'Story Link Conversion Optimized',
    },
  },
  {
    id: 'ev-c1-3',
    dayOfMonth: 24,
    dateStr: '2026-10-24',
    timeStr: '19:30 PM',
    hour: 19.5,
    title: 'Weekend Brand Showcase Invitation',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'CAPITAL_ONE',
    workspaceName: 'Main Studio',
    handle: 'Official Brand Page',
    durationOrPhotos: 'Album (4 Photos)',
    status: 'SCHEDULED',
    caption: 'เปิดบ้านวันหยุดสุดสัปดาห์! สัมผัสประสบการณ์จริงใจกลางเมือง ร่วมกิจกรรมพิเศษและรับโปรโมชั่นพิเศษเฉพาะสัปดาห์นี้ #BrandShowcase #WeekendSpecial',
    captionEn: 'Weekend Open House! Experience prime city center living, join special activities and enjoy exclusive weekly promos #BrandShowcase #WeekendSpecial',
    websiteUrl: 'https://yourbrand.com/events/weekend-showcase',
    previewImage: 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Evening Prime Window',
    aiForecast: {
      predictedReach: '18,500 - 26,000',
      peakMatchScore: 97,
      synergyScore: 'Prime Feed Engagement',
    },
  },
  {
    id: 'ev-coffee-1',
    dayOfMonth: 25,
    dateStr: '2026-10-25',
    timeStr: '10:00 AM',
    hour: 10.0,
    title: 'Sunday Coffee Cupping Masterclass',
    platform: 'INSTAGRAM',
    format: 'STORY',
    workspace: 'COFFEE_CRAFT',
    workspaceName: 'Coffee Craft BKK',
    handle: '@coffeecraft.bkk',
    durationOrPhotos: '24h Story + Link Sticker',
    status: 'SCHEDULED',
    caption: 'เมล็ดกาแฟล็อตใหม่จากแม่จันใต้ คั่วระดับ Light Roast พร้อมเสิร์ฟแล้ววันนี้ที่หน้าร้านทองหล่อ! กดลิงก์เพื่อสั่ง Delivery ได้เลย',
    captionEn: 'New single-origin beans from Mae Jan Tai, light roast profile now brewing at Thong Lo flagship! Tap link for delivery.',
    storyLinkUrl: 'https://lineman.line.me/coffeecraft',
    storyLinkText: 'Order via LINE MAN',
    previewImage: 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Sunday Brunch Wave',
    aiForecast: {
      predictedReach: '8,500 - 12,000',
      peakMatchScore: 94,
      synergyScore: 'Direct Delivery Conversion',
    },
  },
  {
    id: 'ev-c1-4',
    dayOfMonth: 25,
    dateStr: '2026-10-25',
    timeStr: '18:00 PM',
    hour: 18.0,
    title: 'Sunday Evening Review: High-Impact Brand Growth',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    workspace: 'CAPITAL_ONE',
    workspaceName: 'Main Studio',
    handle: 'Official Brand Page',
    durationOrPhotos: '00:59 (9:16)',
    status: 'SCHEDULED',
    caption: 'วิเคราะห์การเติบโตของแบรนด์ยุคใหม่ปี 2026 มีทิศทางอย่างไรในการขยายฐานผู้ติดตาม? สรุปเข้าใจง่ายใน 1 นาที! #BrandStrategy #SocialGrowth',
    captionEn: 'Analyzing 2026 brand growth: How are leaders expanding follower bases? 1-minute breakdown! #BrandStrategy #SocialGrowth',
    previewImage: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '22,000 - 35,000',
      peakMatchScore: 93,
      synergyScore: 'High Intent Audience',
    },
  },
  {
    id: 'ev-acme-4',
    dayOfMonth: 26,
    dateStr: '2026-10-26',
    timeStr: '14:30 PM',
    hour: 14.5,
    title: 'Behind the Scenes: Editing Workflow V2',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: 'Creator Studio Media',
    durationOrPhotos: 'Album (4 Photos)',
    status: 'SCHEDULED',
    caption: 'From rough cut to multi-format distribution in under 20 minutes. Here is how our modern post-production desk runs in 2026. #PostProduction #VideoEditing #RetzPost',
    previewImage: 'https://images.unsplash.com/photo-1536240478700-b869070f9279?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '15,000 - 24,000',
      peakMatchScore: 89,
      synergyScore: 'B2B Creator Audience',
    },
  },
  {
    id: 'ev-retz-1',
    dayOfMonth: 27,
    dateStr: '2026-10-27',
    timeStr: '09:00 AM',
    hour: 9.0,
    title: 'RetzPost Team Collaboration & Role Management Launch',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'RETZPOST',
    workspaceName: 'RetzPost Software',
    handle: 'RetzPost Official',
    durationOrPhotos: 'Album (3 Photos)',
    status: 'SCHEDULED',
    caption: 'Announcing 5-Tier RBAC & Workspace Collaboration for RetzPost! Seamlessly invite Editors, Contributors, and Managers with granular channel credentials. Try it now! #RetzPost #SaaS #ProductUpdate',
    websiteUrl: 'https://retzpost.com/changelog/team-collaboration',
    previewImage: 'https://images.unsplash.com/photo-1551836022-d5d88e9218df?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Morning Tech News Peak',
    aiForecast: {
      predictedReach: '40,000 - 65,000',
      peakMatchScore: 99,
      synergyScore: 'Product Launch Surge',
    },
  },
  {
    id: 'ev-retz-2',
    dayOfMonth: 27,
    dateStr: '2026-10-27',
    timeStr: '12:30 PM',
    hour: 12.5,
    title: 'RetzPost Instant Preview Demo',
    platform: 'INSTAGRAM',
    format: 'STORY',
    workspace: 'RETZPOST',
    workspaceName: 'RetzPost Software',
    handle: '@retzpost.app',
    durationOrPhotos: '24h Story + Link Sticker',
    status: 'SCHEDULED',
    caption: 'See how your feed, story, and reel look before publishing in real-time. Link below!',
    storyLinkUrl: 'https://retzpost.com/demo',
    storyLinkText: 'Try Interactive Demo',
    previewImage: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Lunch Rush Window',
    aiForecast: {
      predictedReach: '14,000 - 20,000',
      peakMatchScore: 95,
      synergyScore: 'High Click-Through Conversion',
    },
  },
  {
    id: 'ev-c1-5',
    dayOfMonth: 28,
    dateStr: '2026-10-28',
    timeStr: '10:00 AM',
    hour: 10.0,
    title: 'Modern Luxury Interior Virtual Tour',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    workspace: 'CAPITAL_ONE',
    workspaceName: 'Main Studio',
    handle: 'Official Brand Page',
    durationOrPhotos: '00:48 (9:16)',
    status: 'SCHEDULED',
    caption: 'ชมยูนิต 12B ตกแต่งสไตล์ Modern Luxury พร้อมเฟอร์นิเจอร์นำเข้าทั้งห้อง ลงทะเบียนรับชมสถานที่จริงได้ที่ลิงก์ในไบโอ #ModernLuxury #VirtualTour',
    captionEn: 'Explore Unit 12B in Modern Luxury style with full imported furniture. Register for private tour at bio link #ModernLuxury #VirtualTour',
    previewImage: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '25,000 - 38,000',
      peakMatchScore: 92,
      synergyScore: 'Visual Property Showcase',
    },
  },
  {
    id: 'ev-acme-5',
    dayOfMonth: 22,
    dateStr: '2026-10-22',
    timeStr: '09:15 AM',
    hour: 9.25,
    title: 'Studio Redesign Tour Master Cut',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: '@CreatorStudioOfficial',
    durationOrPhotos: '00:58 (9:16)',
    status: 'PUBLISHED',
    caption: 'Our $45,000 desk & lighting overhaul is finished. Here is the full breakdown of acoustic panels, monitor arms, and color grading displays! #StudioTour #CreatorStudio',
    liveUrl: 'https://youtube.com/shorts/dQw4w9WgXcQ',
    previewImage: 'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?w=600&auto=format&fit=crop&q=80',
    isPeakHour: true,
    peakLabel: 'Morning Peak',
    metrics: {
      views: 48920,
      likes: 3820,
      comments: 241,
      shares: 980,
      engagementRate: '8.4%',
    },
  },
  {
    id: 'ev-coffee-2',
    dayOfMonth: 21,
    dateStr: '2026-10-21',
    timeStr: '14:00 PM',
    hour: 14.0,
    title: 'Single Origin Pour-over Masterclass Highlight',
    platform: 'INSTAGRAM',
    format: 'FEED_POST',
    workspace: 'COFFEE_CRAFT',
    workspaceName: 'Coffee Craft BKK',
    handle: '@coffeecraft.bkk',
    durationOrPhotos: 'Photo Album (5)',
    status: 'PUBLISHED',
    caption: 'บรรยากาศเวิร์กชอปดริปกาแฟเมื่อวันเสาร์ที่ผ่านมา สนุกสนานและได้ชิมกาแฟจาก 6 แหล่งปลูกทั่วโลก ขอบคุณทุกท่านที่มาร่วมสนุกกันครับ #CoffeeCraftBKK #SpecialtyCoffee',
    captionEn: 'Highlights from Saturday drip coffee workshop: tasting beans from 6 global origins. Thanks to everyone who joined! #CoffeeCraftBKK #SpecialtyCoffee',
    liveUrl: 'https://www.instagram.com/p/C1CoffeeCraftSingle/',
    previewImage: 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=600&auto=format&fit=crop&q=80',
    metrics: {
      views: 6420,
      likes: 712,
      comments: 48,
      shares: 114,
      engagementRate: '6.1%',
    },
  },
  {
    id: 'ev-retz-3',
    dayOfMonth: 23,
    dateStr: '2026-10-23',
    timeStr: '19:30 PM',
    hour: 19.5,
    title: 'RetzPost 2.0 Feature Release: Multi-format Orchestrator',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'RETZPOST',
    workspaceName: 'RetzPost Software',
    handle: 'RetzPost Official',
    durationOrPhotos: 'Infographic + Album (4)',
    status: 'PUBLISHED',
    caption: 'Orchestrating Feed Posts, 24h Stories with Link Stickers, and 9:16 Video Reels in a single editorial timeline. See what is new in RetzPost 2.0! #SocialMediaTech #RetzPost2',
    liveUrl: 'https://www.facebook.com/retzpost/posts/882190',
    websiteUrl: 'https://retzpost.com/features/orchestrator',
    previewImage: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?w=600&auto=format&fit=crop&q=80',
    metrics: {
      views: 21400,
      likes: 1840,
      comments: 112,
      shares: 530,
      clicks: 1240,
      engagementRate: '5.8%',
    },
  },
  {
    id: 'ev-acme-6',
    dayOfMonth: 29,
    dateStr: '2026-10-29',
    timeStr: '15:00 PM',
    hour: 15.0,
    title: 'Studio Lighting Gear Comparison',
    platform: 'YOUTUBE',
    format: 'VIDEO_REEL',
    workspace: 'ACME_CREATOR',
    workspaceName: 'Creator Hub',
    handle: '@CreatorStudioOfficial',
    durationOrPhotos: '00:52 (9:16)',
    status: 'SCHEDULED',
    caption: 'Aputure vs Godox: Which light setup gives you cinema-grade skin tones for under $500? Watch before you buy! #Filmmaking #LightingTips',
    previewImage: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '30,000 - 45,000',
      peakMatchScore: 91,
      synergyScore: 'Tech Gear Engagement',
    },
  },
  {
    id: 'ev-retz-4',
    dayOfMonth: 30,
    dateStr: '2026-10-30',
    timeStr: '19:00 PM',
    hour: 19.0,
    title: 'Friday Feature Highlight: CSV Dispatch & Error Export',
    platform: 'FACEBOOK',
    format: 'FEED_POST',
    workspace: 'RETZPOST',
    workspaceName: 'RetzPost Software',
    handle: 'RetzPost Official',
    durationOrPhotos: 'Single Image Graphic',
    status: 'SCHEDULED',
    caption: 'Need compliance-grade audit logs? RetzPost now exports comprehensive CSV reports for all dispatches, token refreshes, and provider API payloads. #AuditReady #RetzPost',
    previewImage: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '16,000 - 22,000',
      peakMatchScore: 93,
      synergyScore: 'B2B Compliance High Intent',
    },
  },
  {
    id: 'ev-coffee-3',
    dayOfMonth: 31,
    dateStr: '2026-10-31',
    timeStr: '18:00 PM',
    hour: 18.0,
    title: 'Halloween Midnight Roast Limited Drop',
    platform: 'INSTAGRAM',
    format: 'FEED_POST',
    workspace: 'COFFEE_CRAFT',
    workspaceName: 'Coffee Craft BKK',
    handle: '@coffeecraft.bkk',
    durationOrPhotos: 'Album (4)',
    status: 'SCHEDULED',
    caption: 'สเปเชียลเบลนด์เฉพาะค่ำคืนฮาโลวีน กลิ่น Dark Chocolate, Roasted Almond และ Spiced Plum มีจำนวนจำกัดเพียง 50 ถุงเท่านั้น! #HalloweenSpecial #CoffeeCraftBKK',
    captionEn: 'Halloween exclusive special blend with dark chocolate, roasted almond, and spiced plum notes. Limited to 50 bags! #HalloweenSpecial #CoffeeCraftBKK',
    previewImage: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600&auto=format&fit=crop&q=80',
    aiForecast: {
      predictedReach: '11,000 - 16,000',
      peakMatchScore: 96,
      synergyScore: 'Seasonal Holiday Rush',
    },
  },
];

function calendarDate(dateStr: string) {
  return new Date(`${dateStr}T00:00:00Z`);
}

function shiftCalendarDay(dateStr: string, days: number) {
  const date = calendarDate(dateStr);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function calendarHour(timeStr: string) {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours + minutes / 60;
}

export default function EditorialCalendarPage() {
  const { t, locale } = useTranslation();
  const [isMockCleared, setIsMockCleared] = useState<boolean>(true);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>('MONTH');
  const [selectedWorkspace, setSelectedWorkspace] = useState<WorkspaceType>('ALL');

  const [activeWorkspaceId, setActiveWorkspaceIdForCalendar] = useState('');

  useEffect(() => {
    const syncWorkspace = (user: ReturnType<typeof getCurrentUser>) => {
      const id = user?.activeWorkspaceId;
      setActiveWorkspaceIdForCalendar(id && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)
        ? id
        : 'dfec755f-256c-4182-813f-a69266c7b6f0');
    };
    syncWorkspace(getCurrentUser());
    return subscribeToAuthChange(syncWorkspace);
  }, []);

  const fetchBatches = async (signal: AbortSignal) => {
    try {
      const res = await fetch(`/api/publish-batches?workspaceId=${activeWorkspaceId}`, { signal });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.batches)) {
          const mappedEvents: CalendarEventItem[] = [];
          for (const batch of data.batches) {
            if (Array.isArray(batch.jobs)) {
              for (const job of batch.jobs) {
                if (job.lastErrorCode === 'LEGACY_SIMULATION') continue;
                const targetDate = job.scheduledForUtc ? new Date(job.scheduledForUtc) : new Date(job.createdAt);
                if (!Number.isFinite(targetDate.getTime())) continue;
                const { dateStr, timeStr } = formatUtcToWallTime(targetDate, BANGKOK_TIME_ZONE);
                const dayOfMonth = Number(dateStr.slice(-2));
                const hour = calendarHour(timeStr);
                const status: CalendarEventItem['status'] = job.status === 'PUBLISHED' ? 'PUBLISHED' : 'SCHEDULED';

                mappedEvents.push({
                  id: job.id,
                  dayOfMonth,
                  dateStr,
                  timeStr,
                  hour,
                  title: batch.content?.workingTitle || 'Untitled Story',
                  platform: job.platform,
                  format: job.targetFormat || 'FEED_POST',
                  workspace: 'CAPITAL_ONE',
                  workspaceName: 'RetzPost Studio',
                  handle: job.platformAccount?.handle || job.platform,
                  durationOrPhotos:
                    job.targetFormat === 'VIDEO_REEL'
                      ? '00:58 Reel'
                      : job.targetFormat === 'STORY'
                      ? '24h Story'
                      : 'Feed Dispatch',
                  status,
                  caption: batch.content?.sharedCaption || '',
                  liveUrl: job.publication?.remotePermalink,
                });
              }
            }
          }
          if (!signal.aborted) setEvents(mappedEvents);
        }
      }
    } catch (err) {
      if (!signal.aborted) console.error('Failed to fetch calendar batches:', err);
    }
  };

  useEffect(() => {
    if (!activeWorkspaceId) return;
    const controller = new AbortController();
    setEvents([]);
    void fetchBatches(controller.signal);
    return () => controller.abort();
  }, [activeWorkspaceId]);

  // Global active workspace sync
  useEffect(() => {
    const globalWs = getActiveWorkspaceId();
    if (globalWs) {
      const calId = toCalendarWorkspaceId(globalWs) as WorkspaceType;
      setSelectedWorkspace(calId);
    }
    const unsubscribe = subscribeToActiveWorkspace((newWs) => {
      setSelectedWorkspace(toCalendarWorkspaceId(newWs) as WorkspaceType);
    });
    return unsubscribe;
  }, []);

  const handleSelectWorkspace = (calId: WorkspaceType) => {
    setSelectedWorkspace(calId);
    setActiveWorkspaceId(toStandardWorkspaceId(calId));
  };
  const [platformFilter, setPlatformFilter] = useState<'ALL' | PlatformType>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | PostFormat>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'SCHEDULED' | 'PUBLISHED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAiPeakTimes, setShowAiPeakTimes] = useState(true);
  const [today, setToday] = useState('');
  const [viewDate, setViewDate] = useState('');
  const calendarLocale = locale === 'th' ? 'th-TH-u-ca-gregory' : 'en-US';
  const formatCalendarDate = (dateStr: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(calendarLocale, { ...options, timeZone: 'UTC' }).format(calendarDate(dateStr));
  const shortDate = { month: 'short', day: 'numeric' } satisfies Intl.DateTimeFormatOptions;
  const currentMonthStr = viewDate ? formatCalendarDate(viewDate, { month: 'long', year: 'numeric' }) : '';

  useEffect(() => {
    const refreshToday = () => {
      const { dateStr } = formatUtcToWallTime(new Date(), BANGKOK_TIME_ZONE);
      setToday(dateStr);
      setViewDate((current) => current || dateStr);
    };
    refreshToday();
    window.addEventListener('focus', refreshToday);
    const timer = window.setInterval(refreshToday, 30_000);
    return () => {
      window.removeEventListener('focus', refreshToday);
      window.clearInterval(timer);
    };
  }, []);

  const navigateCalendar = (direction: number) => {
    if (!viewDate) return;
    if (viewMode === 'WEEK') {
      setViewDate(shiftCalendarDay(viewDate, direction * 7));
    } else {
      const month = calendarDate(viewDate);
      month.setUTCMonth(month.getUTCMonth() + direction, 1);
      setViewDate(month.toISOString().slice(0, 10));
    }
  };

  // Collapsible Stats Toggle (Defaults to false so Calendar is HERO above the fold)
  const [showStatsOverview, setShowStatsOverview] = useState(false);
  const todayRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to today smoothly on load
  useEffect(() => {
    const timer = setTimeout(() => {
      if (todayRef.current) {
        todayRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [viewDate, today]);

  const handleScrollToToday = () => {
    const { dateStr } = formatUtcToWallTime(new Date(), BANGKOK_TIME_ZONE);
    setToday(dateStr);
    setViewDate(dateStr);
    if (todayRef.current) {
      todayRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };
  
  // Slide-Over Event Inspector State
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [previewDeviceMode, setPreviewDeviceMode] = useState<'MOBILE' | 'DATA'>('MOBILE');

  // Quick Schedule Modal State
  const [quickScheduleModal, setQuickScheduleModal] = useState<{
    isOpen: boolean;
    dateStr: string;
    timeStr: string;
    workspace: 'CAPITAL_ONE' | 'ACME_CREATOR' | 'RETZPOST' | 'COFFEE_CRAFT';
  } | null>(null);

  const openQuickSchedule = (selectedDate?: string, selectedTime?: string) => {
    const next = nextBangkokSchedule();
    const dateStr = selectedDate && selectedDate > next.dateStr ? selectedDate : next.dateStr;
    const timeStr = selectedTime && selectedDate === dateStr && (dateStr > next.dateStr || selectedTime > next.timeStr)
      ? selectedTime
      : next.timeStr;
    setQuickScheduleModal({
      isOpen: true,
      dateStr,
      timeStr,
      workspace: selectedWorkspace === 'ALL' ? 'CAPITAL_ONE' : selectedWorkspace,
    });
  };

  // New post form state for Quick Scheduler
  const [quickTitle, setQuickTitle] = useState('');
  const [quickPlatform, setQuickPlatform] = useState<PlatformType>('FACEBOOK');
  const [quickFormat, setQuickFormat] = useState<PostFormat>('FEED_POST');
  const [quickLinkSticker, setQuickLinkSticker] = useState('');

  // Reschedule inline state inside inspector
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');

  // Quick In-Modal Editor State (Edit title, caption, and schedule in place)
  const [isQuickEditing, setIsQuickEditing] = useState(false);
  const [quickEditTitle, setQuickEditTitle] = useState('');
  const [quickEditCaption, setQuickEditCaption] = useState('');

  // Day dispatches list modal state
  const [dayModal, setDayModal] = useState<{ dateStr: string; events: CalendarEventItem[] } | null>(null);

  // Close modals on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedEvent(null);
        setDayModal(null);
        setQuickScheduleModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Lock body scroll when modal/drawer is open
  useEffect(() => {
    if (selectedEvent || dayModal || quickScheduleModal?.isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [selectedEvent, dayModal, quickScheduleModal]);

  // Toast feedback
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const monthStart = viewDate ? calendarDate(`${viewDate.slice(0, 7)}-01`) : null;
  const monthEnd = monthStart ? new Date(monthStart) : null;
  if (monthEnd) monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1, 0);
  const daysInMonth = Array.from({ length: monthEnd?.getUTCDate() ?? 0 }, (_, i) => i + 1);
  const leadingBlanks = Array.from({ length: monthStart ? (monthStart.getUTCDay() + 6) % 7 : 0 }, (_, i) => i);
  const weekStart = viewDate ? shiftCalendarDay(viewDate, -((calendarDate(viewDate).getUTCDay() + 6) % 7)) : '';
  const weekDates = weekStart ? Array.from({ length: 7 }, (_, i) => shiftCalendarDay(weekStart, i)) : [];
  const hourSlots = Array.from({ length: 12 }, (_, i) => i * 2);

  // Filtered Events
  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      const matchWorkspace = selectedWorkspace === 'ALL' || ev.workspace === selectedWorkspace;
      const matchPlatform = platformFilter === 'ALL' || ev.platform === platformFilter;
      const matchFormat = formatFilter === 'ALL' || ev.format === formatFilter;
      const matchStatus = statusFilter === 'ALL' || ev.status === statusFilter;
      const matchSearch =
        searchQuery.trim() === '' ||
        ev.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ev.caption.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ev.handle.toLowerCase().includes(searchQuery.toLowerCase()) ||
        ev.workspaceName.toLowerCase().includes(searchQuery.toLowerCase());

      return matchWorkspace && matchPlatform && matchFormat && matchStatus && matchSearch;
    });
  }, [events, selectedWorkspace, platformFilter, formatFilter, statusFilter, searchQuery]);

  // KPI Calculations
  const totalEventsCount = filteredEvents.length;
  const publishedCount = filteredEvents.filter((e) => e.status === 'PUBLISHED').length;
  const scheduledCount = filteredEvents.filter((e) => e.status === 'SCHEDULED').length;
  const feedCount = filteredEvents.filter((e) => e.format === 'FEED_POST').length;
  const storyCount = filteredEvents.filter((e) => e.format === 'STORY').length;
  const reelCount = filteredEvents.filter((e) => e.format === 'VIDEO_REEL').length;

  // Handle Event Selection
  const handleOpenEventInspector = (ev: CalendarEventItem) => {
    setSelectedEvent(ev);
    setRescheduleDate(ev.dateStr);
    const { hour, minute, period } = parseTimeString(ev.timeStr);
    setRescheduleTime(formatTimeOutput(hour, minute, period, true));
    setQuickEditTitle(ev.title);
    setQuickEditCaption(ev.caption);
    setIsQuickEditing(false);
  };

  // Handle Quick In-Modal Edit Save
  const handleSaveQuickEdit = () => {
    if (!selectedEvent) return;
    const day = parseInt(rescheduleDate.split('-')[2], 10) || selectedEvent.dayOfMonth;
    const finalTitle = quickEditTitle.trim() || selectedEvent.title;
    const finalCaption = quickEditCaption.trim() || selectedEvent.caption;
    const updated = events.map((item) => {
      if (item.id === selectedEvent.id) {
        return {
          ...item,
          title: finalTitle,
          caption: finalCaption,
          dateStr: rescheduleDate,
          dayOfMonth: day,
          timeStr: rescheduleTime,
          hour: calendarHour(rescheduleTime),
        };
      }
      return item;
    });
    setEvents(updated);
    setSelectedEvent({
      ...selectedEvent,
      title: finalTitle,
      caption: finalCaption,
      dateStr: rescheduleDate,
      dayOfMonth: day,
      timeStr: rescheduleTime,
      hour: calendarHour(rescheduleTime),
    });
    setIsQuickEditing(false);
    showToast(locale === 'en' ? `✓ Saved changes to "${finalTitle}".` : `✓ บันทึกการแก้ไขโพสต์ "${finalTitle}" เรียบร้อยแล้ว`);
  };

  // Handle Rescheduling
  const handleSaveReschedule = () => {
    if (!selectedEvent) return;
    const day = parseInt(rescheduleDate.split('-')[2], 10) || selectedEvent.dayOfMonth;
    const updated = events.map((item) => {
      if (item.id === selectedEvent.id) {
        return {
          ...item,
          dateStr: rescheduleDate,
          dayOfMonth: day,
          timeStr: rescheduleTime,
          hour: calendarHour(rescheduleTime),
        };
      }
      return item;
    });
    setEvents(updated);
    setSelectedEvent({
      ...selectedEvent,
      dateStr: rescheduleDate,
      dayOfMonth: day,
      timeStr: rescheduleTime,
      hour: calendarHour(rescheduleTime),
    });
    showToast(locale === 'en' ? `✓ Rescheduled dispatch to "${rescheduleDate} @ ${rescheduleTime}".` : `✓ เลื่อนกำหนดการเผยแพร่เป็น "${rescheduleDate} @ ${rescheduleTime}" เรียบร้อยแล้ว`);
  };

  // Handle Quick Schedule Submit
  const handleQuickScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickScheduleModal || !quickTitle.trim()) return;
    const now = formatUtcToWallTime(new Date(), BANGKOK_TIME_ZONE);
    if (`${quickScheduleModal.dateStr}T${quickScheduleModal.timeStr}` <= `${now.dateStr}T${now.timeStr}`) {
      showToast(t('create.scheduleInPast'));
      return;
    }

    const newId = `ev-new-${Date.now()}`;
    const newEvent: CalendarEventItem = {
      id: newId,
      dayOfMonth: Number(quickScheduleModal.dateStr.slice(-2)),
      dateStr: quickScheduleModal.dateStr,
      timeStr: quickScheduleModal.timeStr,
      hour: calendarHour(quickScheduleModal.timeStr),
      title: quickTitle,
      platform: quickPlatform,
      format: quickFormat,
      workspace: quickScheduleModal.workspace,
      workspaceName: WORKSPACE_CONFIG[quickScheduleModal.workspace].name,
      handle: quickScheduleModal.workspace === 'CAPITAL_ONE' ? 'Official Brand Page' : quickScheduleModal.workspace === 'RETZPOST' ? 'RetzPost Official' : '@creator_official',
      durationOrPhotos: quickFormat === 'STORY' ? '24h Story + Link Sticker' : quickFormat === 'VIDEO_REEL' ? '00:45 (9:16)' : 'Feed Album',
      status: 'SCHEDULED',
      caption: `${quickTitle} — Scheduled via Calendar Quick Dispatch Desk.`,
      storyLinkUrl: quickFormat === 'STORY' && quickLinkSticker.trim() ? quickLinkSticker : undefined,
      storyLinkText: quickFormat === 'STORY' ? 'Learn More' : undefined,
      isPeakHour: true,
      peakLabel: 'Optimized Dispatch',
      aiForecast: {
        predictedReach: '15,000 - 25,000',
        peakMatchScore: 95,
        synergyScore: 'Fast Cadence Synergized',
      },
    };

    setEvents([newEvent, ...events]);
    setQuickScheduleModal(null);
    setQuickTitle('');
    setQuickLinkSticker('');
    showToast(locale === 'en' ? `✓ Added "${quickTitle}" to calendar on ${newEvent.dateStr}!` : `✓ เพิ่มโพสต์ใหม่ "${quickTitle}" ลงในปฏิทินวันที่ ${newEvent.dateStr} เรียบร้อย!`);
  };

  // Helper for platform styling
  const getPlatformBadge = (plat: PlatformType) => {
    switch (plat) {
      case 'FACEBOOK':
        return { name: 'Facebook', color: 'bg-[#1877F2] text-white', dot: 'bg-[#1877F2]' };
      case 'INSTAGRAM':
        return { name: 'Instagram', color: 'bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#F77737] text-white', dot: 'bg-[#DD2A7B]' };
      case 'YOUTUBE':
        return { name: 'YouTube', color: 'bg-[#FF0000] text-white', dot: 'bg-[#FF0000]' };
      case 'TIKTOK':
        return { name: 'TikTok', color: 'bg-[#000000] text-cyan-400 border border-cyan-500/30', dot: 'bg-[#00F2FE]' };
    }
  };

  const getFormatBadge = (fmt: PostFormat) => {
    switch (fmt) {
      case 'FEED_POST':
        return { label: 'Feed', color: 'bg-brand-indigo text-white' };
      case 'STORY':
        return { label: 'Story 24h', color: 'bg-accent-terracotta text-white' };
      case 'VIDEO_REEL':
        return { label: 'Reel 9:16', color: 'bg-semantic-info text-white' };
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-6 right-6 z-50 flex items-center gap-2 px-4 py-3 bg-ink-primary text-paper-canvas text-xs font-mono rounded-editorial shadow-2xl border border-white/20 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-semantic-success" />
          <span>{toastMessage}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Masthead */}
      <Masthead
        folio={locale === 'th' ? 'สายพานงานเผยแพร่ & ตารางบรรณาธิการ' : 'EDITORIAL CADENCE & INTELLIGENT DISPATCH DESK'}
        editionDate={locale === 'th' ? 'ปฏิทินงาน • เอเชีย/กรุงเทพฯ (UTC+7)' : 'EDITORIAL CALENDAR • ASIA/BANGKOK (UTC+7)'}
        title={t('calendar.pageTitle')}
        subtitle={t('calendar.pageSubtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/create"
              className="inline-flex items-center gap-2 px-4 py-2 bg-brand-indigo text-white text-xs font-sans font-semibold rounded-editorial hover:bg-brand-indigo-hover transition-all shadow-xs active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>{locale === 'th' ? 'สร้างโพสต์ใหม่' : 'Studio Desk'}</span>
            </Link>
            <button
              onClick={() => openQuickSchedule()}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-paper-raised border border-border-rule text-ink-primary text-xs font-semibold rounded-editorial hover:bg-paper-subtle transition-all shadow-xs cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-accent-terracotta" />
              <span>Quick Dispatch</span>
            </button>
          </div>
        }
      />

      {/* Compact Cadence Intelligence Strip (Calendar First UX) */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-paper-raised border border-border-rule rounded-editorial text-xs shadow-2xs">
        <div className="flex flex-wrap items-center gap-3">
          {/* Quick Metrics */}
          <div className="flex items-center gap-1.5 font-mono">
            <CalendarDays className="w-3.5 h-3.5 text-brand-indigo shrink-0" />
            <span className="font-bold text-ink-primary">{totalEventsCount} {locale === 'en' ? 'Posts' : 'โพสต์'}</span>
            <span className="text-[11px] text-semantic-success font-medium">({publishedCount} {locale === 'en' ? 'Live' : 'สด'} • {scheduledCount} {locale === 'en' ? 'In Queue' : 'ในคิว'})</span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-ink-secondary font-mono border-l border-border-rule pl-3">
            <TrendingUp className="w-3.5 h-3.5 text-semantic-success shrink-0" />
            <span className="font-bold text-ink-primary">{isMockCleared || events.length === 0 ? '0' : '185.4K'}</span>
            <span className="text-[10px] text-semantic-success font-semibold">({isMockCleared || events.length === 0 ? '0%' : '+24%'})</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-ink-secondary font-mono border-l border-border-rule pl-3">
            <Flame className="w-3.5 h-3.5 text-accent-terracotta shrink-0" />
            <span>AI Match:</span>
            <strong className="text-accent-terracotta">{isMockCleared || events.length === 0 ? '—' : '94%'}</strong>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-ink-secondary font-mono border-l border-border-rule pl-3">
            <Zap className="w-3.5 h-3.5 text-accent-terracotta shrink-0" />
            <span className="text-accent-terracotta font-semibold">{locale === 'en' ? 'Peak Hours:' : 'ชั่วโมง Peak:'}</span>
            <span className="text-ink-primary font-bold">08:30 / 11:30 / 19:30</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAiPeakTimes(!showAiPeakTimes)}
            className={`px-2 py-1 text-[11px] font-mono rounded border transition-colors flex items-center gap-1 cursor-pointer ${
              showAiPeakTimes
                ? 'bg-accent-terracotta text-white border-accent-terracotta font-semibold'
                : 'bg-paper-canvas text-ink-secondary border-border-rule hover:text-ink-primary'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            <span>{showAiPeakTimes ? (locale === 'en' ? 'Highlight Peak Times' : 'เน้นช่วงเวลา Peak') : (locale === 'en' ? 'Peak Hours' : 'ชั่วโมง Peak')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowStatsOverview(!showStatsOverview)}
            className="px-2.5 py-1 text-[11px] font-mono rounded bg-paper-canvas hover:bg-paper-subtle border border-border-rule text-brand-indigo font-semibold transition-colors flex items-center gap-1 cursor-pointer"
          >
            <BarChart3 className="w-3 h-3" />
            <span>{showStatsOverview ? (locale === 'en' ? 'Collapse Stats ▲' : 'ย่อสรุป ▲') : (locale === 'en' ? 'Full KPI Stats ▼' : 'ดูสถิติเต็ม ▼')}</span>
          </button>
        </div>
      </div>

      {/* Expanded Stats Drawer (Toggled by user) */}
      {showStatsOverview && (
        <div className="space-y-3 animate-in fade-in duration-200">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3.5 bg-paper-raised border border-border-rule rounded-card shadow-xs">
              <div className="flex items-center justify-between text-ink-secondary text-[11px] font-mono mb-1">
                <span>TOTAL DISPATCHES</span>
                <CalendarDays className="w-3.5 h-3.5 text-brand-indigo" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-2xl font-bold text-ink-primary">{totalEventsCount}</span>
                <span className="text-[11px] font-mono text-semantic-success">
                  {publishedCount} Live • {scheduledCount} Queued
                </span>
              </div>
            </div>

            <div className="p-3.5 bg-paper-raised border border-border-rule rounded-card shadow-xs">
              <div className="flex items-center justify-between text-ink-secondary text-[11px] font-mono mb-1">
                <span>ESTIMATED REACH</span>
                <TrendingUp className="w-3.5 h-3.5 text-semantic-success" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-2xl font-bold text-ink-primary">{isMockCleared || events.length === 0 ? '0' : '185.4K'}</span>
                <span className="text-[11px] font-mono text-ink-secondary">{isMockCleared || events.length === 0 ? '0% vs last mo' : '+24% vs last mo'}</span>
              </div>
            </div>

            <div className="p-3.5 bg-paper-raised border border-border-rule rounded-card shadow-xs">
              <div className="flex items-center justify-between text-ink-secondary text-[11px] font-mono mb-1">
                <span>FORMAT MIX RATIO</span>
                <Layers className="w-3.5 h-3.5 text-accent-terracotta" />
              </div>
              <div className="flex items-center gap-2 font-mono text-xs mt-1">
                <span className="px-1.5 py-0.5 rounded bg-brand-indigo/10 text-brand-indigo font-bold">{feedCount} Feed</span>
                <span className="px-1.5 py-0.5 rounded bg-accent-terracotta/10 text-accent-terracotta font-bold">{storyCount} Story</span>
                <span className="px-1.5 py-0.5 rounded bg-semantic-info/10 text-semantic-info font-bold">{reelCount} Reel</span>
              </div>
            </div>

            <div className="p-3.5 bg-paper-raised border border-border-rule rounded-card shadow-xs">
              <div className="flex items-center justify-between text-ink-secondary text-[11px] font-mono mb-1">
                <span>AI PEAK ACCURACY</span>
                <Flame className="w-3.5 h-3.5 text-accent-terracotta" />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-serif text-2xl font-bold text-accent-terracotta">{isMockCleared || events.length === 0 ? '—' : '94%'}</span>
                <span className="text-[11px] font-mono text-ink-secondary">Prime Window Match</span>
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-gradient-to-r from-amber-500/10 via-accent-terracotta/5 to-transparent border border-accent-terracotta/20 rounded-card flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-accent-terracotta/15 flex items-center justify-center text-accent-terracotta shrink-0">
                <Flame className="w-4 h-4 fill-accent-terracotta text-accent-terracotta" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-serif font-bold text-ink-primary text-sm">AI Peak Audience Engagement Windows</span>
                  <span className="px-1.5 py-0.2 rounded bg-accent-terracotta text-white font-mono text-[9px] uppercase font-bold">
                    Live Algorithm
                  </span>
                </div>
                <p className="text-ink-secondary text-[11px]">
                  Bangkok Audience Peak: <strong className="text-ink-primary">08:30 - 09:30 AM</strong> (Exec & Real Estate Feed) •{' '}
                  <strong className="text-ink-primary">11:30 AM - 13:00 PM</strong> (Lunch Story Swipes) •{' '}
                  <strong className="text-ink-primary">19:30 - 21:30 PM</strong> (Prime Evening Reels).
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Workspace Filter Bar (Smart Hybrid: Top Active Pills + Searchable More Dropdown) */}
      <div className="pb-2 border-b border-border-rule">
        <SmartFilterBar
          label={
            <span className="text-[10px] font-mono uppercase font-bold text-ink-secondary flex items-center gap-1.5 mr-1.5">
              <Globe className="w-3.5 h-3.5 text-brand-indigo" />
              <span>Workspace:</span>
            </span>
          }
          items={isMockCleared ? [
            { id: 'ALL', label: 'All Workspaces', count: events.length }
          ] : [
            { id: 'ALL', label: 'All Workspaces', count: events.length },
            ...(['CAPITAL_ONE', 'ACME_CREATOR', 'RETZPOST', 'COFFEE_CRAFT'] as const).map((wsKey) => ({
              id: wsKey,
              label: WORKSPACE_CONFIG[wsKey].name,
              count: events.filter((e) => e.workspace === wsKey).length,
              icon: <Sticker name={WORKSPACE_CONFIG[wsKey].sticker} size="xs" inline />,
            })),
          ]}
          selectedId={selectedWorkspace}
          onSelect={(id) => handleSelectWorkspace(id as any)}
          maxVisiblePills={4}
          moreButtonText={locale === 'en' ? 'More Workspaces' : 'โปรเจกต์อื่นๆ'}
          searchPlaceholder={locale === 'en' ? 'Search workspaces...' : 'ค้นหา Workspace...'}
        />
      </div>

      {/* Zero State Alert when Calendar has 0 Events */}
      {filteredEvents.length === 0 && (
        <EditorialEmptyState
          stickerName="calendar-deadline"
          badgeText="Editorial Calendar • Active Workspace"
          title={locale === 'en' ? 'No scheduled dispatches in calendar yet' : 'ยังไม่มีกำหนดการเผยแพร่ในปฏิทิน'}
          description={locale === 'en' ? 'Schedule dispatches in advance within Golden Peak Slots, or click any calendar day to set a publishing time.' : 'จัดตารางเวลาเผยแพร่คอนเทนต์ล่วงหน้าในช่อง Golden Peak Slots หรือคลิกที่แต่ละวันในปฏิทินเพื่อตั้งเวลาปล่อยโพสต์ทันที'}
          tipText={locale === 'en' ? 'RetzPost calculates Bangkok Golden Peak Slots (08:30 AM and 07:30 PM) to maximize organic reach.' : 'RetzPost มีระบบคำนวณ Bangkok Golden Peak Slots (เวลาทองของคนไทย: 08:30 น. และ 19:30 น.) เพื่อเพิ่ม Organic Reach'}
          actionLabel={locale === 'en' ? '+ Schedule New Dispatch (Compose Dispatch)' : '+ จัดตารางโพสต์ใหม่'}
          actionHref="/create"
        />
      )}

      {/* Control Toolbar: Navigation, View Modes & Filters */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 p-4 bg-paper-raised border border-border-rule rounded-card text-xs">
        {/* Left: Date Navigation & Timezone */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 border border-border-rule rounded-editorial bg-paper-canvas p-1 shadow-2xs">
            <button
              onClick={() => navigateCalendar(-1)}
              className="p-1 hover:bg-paper-subtle rounded text-ink-secondary hover:text-ink-primary transition-colors"
              title={viewMode === 'WEEK' ? 'Previous Week' : 'Previous Month'}
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-serif font-bold text-sm px-2 text-ink-primary tracking-tight">
              {currentMonthStr}
            </span>
            <button
              onClick={() => navigateCalendar(1)}
              className="p-1 hover:bg-paper-subtle rounded text-ink-secondary hover:text-ink-primary transition-colors"
              title={viewMode === 'WEEK' ? 'Next Week' : 'Next Month'}
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={handleScrollToToday}
            className="px-2.5 py-1.5 border border-brand-indigo/30 bg-brand-indigo/10 text-brand-indigo rounded-editorial font-mono text-[11px] font-bold hover:bg-brand-indigo hover:text-white transition-all shadow-2xs cursor-pointer flex items-center gap-1 active:scale-[0.98]"
            title={locale === 'en' ? 'Jump to today and view live dispatches' : 'คลิกเพื่อเลื่อนดูวันนี้และโพสต์สดทันที'}
          >
            <span>{locale === 'en' ? 'Today' : 'วันนี้'}{today && ` (${formatCalendarDate(today, shortDate)})`}</span>
          </button>

          <div className="flex items-center gap-1.5 font-mono text-[11px] text-ink-secondary border-l border-border-rule pl-3">
            <span className="w-2 h-2 rounded-full bg-semantic-success animate-pulse" />
            <span>Asia/Bangkok (UTC+7)</span>
          </div>
        </div>

        {/* Center: Search Box */}
        <div className="relative flex-1 max-w-xs">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            placeholder="Search campaigns, captions, handles..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-1.5 bg-paper-canvas border border-border-rule rounded-editorial text-xs font-mono text-ink-primary placeholder:text-ink-muted focus:outline-hidden focus:border-brand-indigo"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink-primary"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Right: View Modes & Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* View Mode Switcher */}
          <div className="flex items-center gap-0.5 border border-border-rule rounded-editorial p-0.5 bg-paper-subtle font-mono text-[11px]">
            <button
              onClick={() => setViewMode('MONTH')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                viewMode === 'MONTH'
                  ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Month</span>
            </button>
            <button
              onClick={() => setViewMode('WEEK')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                viewMode === 'WEEK'
                  ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Week</span>
            </button>
            <button
              onClick={() => setViewMode('AGENDA')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                viewMode === 'AGENDA'
                  ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                  : 'text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Ledger</span>
            </button>
          </div>

          {/* Format Filter */}
          <div className="flex items-center gap-0.5 border border-border-rule rounded-editorial p-0.5 bg-paper-subtle font-mono text-[11px]">
            {(['ALL', 'FEED_POST', 'STORY', 'VIDEO_REEL'] as const).map((fmt) => (
              <button
                key={fmt}
                onClick={() => setFormatFilter(fmt)}
                className={`px-2 py-1 rounded transition-colors ${
                  formatFilter === fmt
                    ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {fmt === 'ALL' ? 'All' : fmt === 'FEED_POST' ? 'Feed' : fmt === 'STORY' ? 'Story' : 'Reel'}
              </button>
            ))}
          </div>

          {/* Platform Filter Custom Dropdown */}
          <div className="w-36">
            <CustomDropdown
              options={[
                { value: 'ALL', label: 'All Channels', badge: 'All' },
                { value: 'FACEBOOK', label: 'Facebook', badge: 'Meta' },
                { value: 'INSTAGRAM', label: 'Instagram', badge: 'IG' },
                { value: 'YOUTUBE', label: 'YouTube', badge: 'YT' },
                { value: 'TIKTOK', label: 'TikTok', badge: 'TT' },
              ]}
              value={platformFilter}
              onChange={(val) => setPlatformFilter(val as any)}
              size="sm"
            />
          </div>

          {/* Status Filter Custom Dropdown */}
          <div className="w-32">
            <CustomDropdown
              options={[
                { value: 'ALL', label: 'All Status' },
                { value: 'SCHEDULED', label: 'Scheduled', badge: 'Queue', badgeColor: 'bg-brand-indigo/15 text-brand-indigo' },
                { value: 'PUBLISHED', label: 'Published Live', badge: 'Live', badgeColor: 'bg-semantic-success/15 text-semantic-success' },
              ]}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val as any)}
              size="sm"
            />
          </div>
        </div>
      </div>

      {/* MAIN VIEWPORT */}
      {viewMode === 'MONTH' && (
        <div className="bg-paper-raised border border-border-rule rounded-card overflow-hidden shadow-xs">
          {/* Weekday Table Header */}
          <div className="grid grid-cols-7 border-b border-border-rule bg-paper-subtle font-mono text-[11px] text-ink-secondary uppercase text-center py-2.5">
            <span>Monday</span>
            <span>Tuesday</span>
            <span>Wednesday</span>
            <span>Thursday</span>
            <span>Friday</span>
            <span>Saturday</span>
            <span>Sunday</span>
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 divide-x divide-y divide-border-rule">
            {leadingBlanks.map((b) => (
              <div key={`blank-${b}`} className="min-h-[58px] bg-paper-canvas/30 p-2 text-ink-muted/40 font-mono text-[10px]" />
            ))}

            {daysInMonth.map((day) => {
              const dateStr = `${viewDate.slice(0, 7)}-${String(day).padStart(2, '0')}`;
              const dayEvents = filteredEvents.filter((e) => e.dateStr === dateStr);
              const isToday = dateStr === today;
              const hasPeakTime = showAiPeakTimes && dayEvents.some((event) => event.isPeakHour);
              const hasEvents = dayEvents.length > 0;

              return (
                <div
                  key={dateStr}
                  ref={isToday ? todayRef : undefined}
                  className={`p-2 transition-all group relative flex flex-col justify-between ${
                    hasEvents || isToday ? 'min-h-[145px]' : 'min-h-[58px]'
                  } ${
                    isToday ? 'bg-brand-indigo/10 ring-2 ring-brand-indigo ring-inset shadow-xs' : 'hover:bg-paper-subtle/30'
                  }`}
                >
                  <div>
                    {/* Date Cell Header */}
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`font-serif text-sm font-semibold transition-all ${
                            isToday
                              ? 'w-6 h-6 rounded-full bg-brand-indigo text-white flex items-center justify-center text-xs shadow-xs font-bold'
                              : 'text-ink-primary'
                          }`}
                        >
                          {day}
                        </span>
                        {isToday && (
                          <span className="font-mono text-[9px] uppercase font-bold text-brand-indigo tracking-tight">
                            {locale === 'en' ? 'Today' : 'วันนี้'}
                          </span>
                        )}
                        {hasPeakTime && (
                          <span
                            title="AI High Engagement Window Detected"
                            className="flex items-center text-[9px] font-mono font-bold text-accent-terracotta"
                          >
                            <Flame className="w-3 h-3 fill-accent-terracotta" />
                          </span>
                        )}
                      </div>

                      {/* Quick Add Button on Hover */}
                      <div className="flex items-center gap-1">
                        {dayEvents.length > 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDayModal({
                                dateStr,
                                events: dayEvents,
                              });
                            }}
                            title={locale === 'en' ? `View all ${dayEvents.length} dispatches for day ${day}` : `คลิกเพื่อดูรายการโพสต์ทั้ง ${dayEvents.length} รายการของวันที่ ${day}`}
                            className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded-full bg-paper-subtle hover:bg-brand-indigo hover:text-white border border-border-rule text-ink-secondary transition-colors cursor-pointer"
                          >
                            {dayEvents.length}
                          </button>
                        )}
                        <button
                          onClick={() => openQuickSchedule(dateStr)}
                          title={locale === 'en'
                            ? `Schedule a post for ${formatCalendarDate(dateStr, shortDate)}`
                            : `ตั้งเวลาเผยแพร่วันที่ ${formatCalendarDate(dateStr, shortDate)}`}
                          className="opacity-0 group-hover:opacity-100 p-0.5 rounded bg-brand-indigo text-white hover:bg-brand-indigo-hover transition-opacity cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Events List for this Day - Fixed Max Visible (2 Items) + Modal for the rest */}
                    {(() => {
                      const MAX_VISIBLE_EVENTS = 2;
                      const displayedEvents = dayEvents.slice(0, MAX_VISIBLE_EVENTS);
                      const remainingCount = dayEvents.length - MAX_VISIBLE_EVENTS;

                      return (
                        <div className="space-y-1.5">
                          {displayedEvents.map((ev) => {
                            const plat = getPlatformBadge(ev.platform);
                            const fmt = getFormatBadge(ev.format);
                            const isLive = ev.status === 'PUBLISHED';

                            return (
                              <div
                                key={ev.id}
                                onClick={() => handleOpenEventInspector(ev)}
                                className="p-1.5 rounded-editorial bg-paper-canvas border border-border-rule hover:border-brand-indigo hover:shadow-xs cursor-pointer transition-all text-[10px] group/card relative"
                              >
                                <div className="flex items-center justify-between mb-0.5">
                                  <span className="font-mono font-bold text-ink-secondary flex items-center gap-1.5">
                                    <SocialPlatformIcon platform={ev.platform} format={ev.format} size={13} />
                                    <span>{ev.timeStr}</span>
                                  </span>
                                  <div className="flex items-center gap-1">
                                    <span className={`px-1 py-0.2 rounded text-[8px] font-mono font-bold uppercase ${fmt.color}`}>
                                      {fmt.label}
                                    </span>
                                    {isLive && (
                                      <span className="flex items-center gap-0.5 text-[8px] font-mono font-bold text-semantic-success">
                                        <span className="w-1 h-1 rounded-full bg-semantic-success animate-ping" />
                                        <span>LIVE</span>
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <p className="font-serif font-medium text-ink-primary line-clamp-1 leading-snug group-hover/card:text-brand-indigo">
                                  {ev.title}
                                </p>

                                <div className="flex items-center justify-between text-[8px] font-mono text-ink-secondary mt-0.5">
                                  <span className="truncate max-w-[95px] inline-flex items-center gap-1">
                                    <Sticker name={WORKSPACE_CONFIG[ev.workspace]?.sticker || 'ws-software'} size="xs" inline />
                                    <span>{ev.handle}</span>
                                  </span>
                                  {ev.storyLinkUrl && (
                                    <span className="text-accent-terracotta flex items-center gap-0.5" title="Story Link Sticker Attached">
                                      <Link2 className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                  {ev.liveUrl && (
                                    <span className="text-brand-indigo font-bold flex items-center gap-0.5">
                                      <span>View</span>
                                      <ExternalLink className="w-2.5 h-2.5" />
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {/* Fixed View: Show Modal Button instead of inline expansion */}
                          {remainingCount > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDayModal({
                                  dateStr,
                                  events: dayEvents,
                                });
                              }}
                              className="w-full text-center py-1 px-1.5 rounded-editorial bg-brand-indigo/10 hover:bg-brand-indigo text-brand-indigo hover:text-white text-[9px] font-mono font-bold transition-all flex items-center justify-center gap-1 shadow-2xs cursor-pointer border border-brand-indigo/20 active:scale-[0.98]"
                              title={locale === 'en' ? `Open modal to view remaining ${remainingCount} dispatches for day ${day}` : `คลิกเพื่อเปิด Modal ดูรายการโพสต์ทั้งหมดอีก ${remainingCount} รายการของวันที่ ${day}`}
                            >
                              <Layers className="w-3 h-3 shrink-0" />
                              <span>{locale === 'en' ? `+${remainingCount} more (Modal)` : `ดูอีก ${remainingCount} โพสต์`}</span>
                            </button>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* WEEKLY TIME-GRID HORIZON VIEW */}
      {viewMode === 'WEEK' && (
        <div className="bg-paper-raised border border-border-rule rounded-card overflow-hidden shadow-xs">
          <div className="p-3 bg-paper-subtle border-b border-border-rule flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-serif font-bold text-ink-primary">
                {weekStart && `${formatCalendarDate(weekStart, shortDate)} – ${formatCalendarDate(weekDates[6], { ...shortDate, year: 'numeric' })}`}
              </span>
              <span className="px-2 py-0.5 rounded bg-brand-indigo/10 text-brand-indigo font-mono text-[10px] font-bold">
                7 Days Timeline
              </span>
            </div>
            <div className="text-[11px] font-mono text-ink-secondary">
              Click any hour slot to schedule at that time
            </div>
          </div>

          <div className="grid grid-cols-8 divide-x divide-border-rule min-w-[800px] overflow-x-auto">
            {/* Time Slot column */}
            <div className="divide-y divide-border-rule font-mono text-[10px] text-ink-muted bg-paper-subtle/50 text-center">
              <div className="h-10 flex items-center justify-center font-bold text-ink-secondary">Time (UTC+7)</div>
              {hourSlots.map((hour) => (
                <div key={hour} className="h-28 flex items-center justify-center p-1">
                  <span>{String(hour).padStart(2, '0')}:00</span>
                </div>
              ))}
            </div>

            {weekDates.map((dateStr) => {
              const isToday = dateStr === today;
              const dayEvents = filteredEvents.filter((e) => e.dateStr === dateStr);

              return (
                <div key={dateStr} ref={isToday ? todayRef : undefined} className={`divide-y divide-border-rule ${isToday ? 'bg-brand-indigo/5' : ''}`}>
                  {/* Column Header */}
                  <div
                    className={`h-10 px-2 flex items-center justify-between font-mono text-[11px] ${
                      isToday ? 'bg-brand-indigo text-white font-bold' : 'bg-paper-subtle text-ink-primary'
                    }`}
                  >
                    <span>{formatCalendarDate(dateStr, { weekday: 'short', day: 'numeric' })}</span>
                    {dayEvents.length > 0 && (
                      <span className={`px-1.5 py-0.2 rounded-full text-[9px] ${isToday ? 'bg-white text-brand-indigo' : 'bg-paper-raised text-ink-secondary border border-border-rule'}`}>
                        {dayEvents.length}
                      </span>
                    )}
                  </div>

                  {/* Hourly buckets */}
                  {hourSlots.map((hourSlot) => {
                    const slotEvents = dayEvents.filter((e) => e.hour >= hourSlot && e.hour < hourSlot + 2);
                    const isPeak = showAiPeakTimes && (hourSlot === 8 || hourSlot === 12 || hourSlot === 18);

                    return (
                      <div
                        key={hourSlot}
                        onClick={() => {
                          if (slotEvents.length === 0) {
                            openQuickSchedule(dateStr, `${String(hourSlot).padStart(2, '0')}:00`);
                          }
                        }}
                        className={`h-28 p-1.5 transition-colors relative group/slot cursor-pointer flex flex-col gap-1 overflow-y-auto ${
                          slotEvents.length === 0 ? 'hover:bg-brand-indigo/10' : ''
                        }`}
                      >
                        {isPeak && slotEvents.length === 0 && (
                          <div className="absolute top-1 right-1 opacity-25 group-hover/slot:opacity-80">
                            <Flame className="w-3 h-3 text-accent-terracotta" />
                          </div>
                        )}

                        {slotEvents.length === 0 && (
                          <div className="h-full flex items-center justify-center opacity-0 group-hover/slot:opacity-100 font-mono text-[9px] text-brand-indigo">
                            + Quick Slot
                          </div>
                        )}

                        {slotEvents.map((ev) => {
                          const plat = getPlatformBadge(ev.platform);
                          const fmt = getFormatBadge(ev.format);

                          return (
                            <div
                              key={ev.id}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenEventInspector(ev);
                              }}
                              className="p-1 rounded bg-paper-canvas border border-border-rule hover:border-brand-indigo text-[9px] shadow-2xs cursor-pointer group/card"
                            >
                              <div className="flex items-center justify-between font-mono">
                                <span className="font-bold text-ink-primary flex items-center gap-1.5">
                                  <SocialPlatformIcon platform={ev.platform} format={ev.format} size={12} />
                                  <span>{ev.timeStr}</span>
                                </span>
                                <span className={`px-1 py-0.2 rounded text-[7px] font-bold ${fmt.color}`}>
                                  {fmt.label}
                                </span>
                              </div>
                              <p className="font-serif font-medium text-ink-primary line-clamp-1 mt-0.5">
                                {ev.title}
                              </p>
                              <div className="flex items-center justify-between text-[8px] font-mono text-ink-secondary mt-0.5">
                                <Sticker name={WORKSPACE_CONFIG[ev.workspace]?.sticker || 'ws-software'} size="xs" inline />
                                {ev.status === 'PUBLISHED' ? (
                                  <span className="text-semantic-success font-bold">LIVE</span>
                                ) : (
                                  <span className="inline-flex items-center gap-0.5">
                                    {ev.aiForecast?.peakMatchScore ? (
                                      <>
                                        <Sticker name="viral-flame" size="xs" inline />
                                        <span>{ev.aiForecast.peakMatchScore}%</span>
                                      </>
                                    ) : (
                                      'Queued'
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* AGENDA / CADENCE LEDGER VIEW */}
      {viewMode === 'AGENDA' && (
        <div className="space-y-4">
          <div className="p-3 bg-paper-raised border border-border-rule rounded-card flex items-center justify-between text-xs">
            <span className="font-mono text-ink-secondary">
              Showing <strong className="text-ink-primary">{filteredEvents.length}</strong> dispatches across {selectedWorkspace === 'ALL' ? 'all workspaces' : WORKSPACE_CONFIG[selectedWorkspace].name}
            </span>
            <div className="flex items-center gap-2 font-mono text-[11px]">
              <span className="text-semantic-success">● {publishedCount} Published</span>
              <span className="text-ink-secondary">•</span>
              <span className="text-brand-indigo flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                <span>{scheduledCount} Scheduled</span>
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {filteredEvents.map((ev) => {
              const plat = getPlatformBadge(ev.platform);
              const fmt = getFormatBadge(ev.format);
              const ws = WORKSPACE_CONFIG[ev.workspace];
              const isLive = ev.status === 'PUBLISHED';

              return (
                <div
                  key={ev.id}
                  onClick={() => handleOpenEventInspector(ev)}
                  className="p-4 bg-paper-raised border border-border-rule rounded-card hover:border-brand-indigo transition-all shadow-xs hover:shadow-md cursor-pointer flex flex-col md:flex-row items-start md:items-center justify-between gap-4 group"
                >
                  {/* Left: Thumbnail & Timing */}
                  <div className="flex items-start gap-4">
                    <div className="w-16 h-16 rounded-editorial bg-paper-subtle border border-border-rule overflow-hidden relative shrink-0 flex items-center justify-center">
                      {ev.previewImage ? (
                        <img src={ev.previewImage} alt={ev.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      ) : (
                        <CalendarIcon className="w-6 h-6 text-ink-muted" />
                      )}
                      <span className={`absolute bottom-1 right-1 px-1 py-0.2 rounded text-[7px] font-mono font-bold ${fmt.color}`}>
                        {fmt.label}
                      </span>
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                        <span className="font-bold text-ink-primary flex items-center gap-1.5">
                          <SocialPlatformIcon platform={ev.platform} format={ev.format} size={15} />
                          <span>{ev.dateStr} @ {ev.timeStr}</span>
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border ${ws.color}`}>
                          <Sticker name={ws.sticker} size="xs" inline />
                          <span>{ws.name}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border border-border-rule bg-paper-canvas flex items-center gap-1">
                          <SocialPlatformIcon platform={ev.platform} format={ev.format} size={14} />
                          <span>{plat.name}</span>
                        </span>
                        {ev.isPeakHour && (
                          <span className="px-1.5 py-0.2 rounded bg-brand-indigo/10 text-brand-indigo text-[9px] font-bold flex items-center gap-1">
                            <TrendingUp className="w-3 h-3 text-brand-indigo" />
                            <span>{ev.peakLabel || 'Peak Window'}</span>
                          </span>
                        )}
                      </div>

                      <h4 className="font-serif font-bold text-base text-ink-primary group-hover:text-brand-indigo transition-colors">
                        {ev.title}
                      </h4>

                      <p className="text-xs text-ink-secondary line-clamp-2 max-w-2xl font-sans">
                        {ev.caption}
                      </p>

                      <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-ink-muted pt-1">
                        <span>Handle: {ev.handle}</span>
                        <span>•</span>
                        <span>Spec: {ev.durationOrPhotos}</span>
                        {ev.storyLinkUrl && (
                          <>
                            <span>•</span>
                            <span className="text-accent-terracotta flex items-center gap-1">
                              <Link2 className="w-3 h-3" />
                              <span>Sticker: {ev.storyLinkText || ev.storyLinkUrl}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Metrics / Prediction & Action Links */}
                  <div className="flex items-center gap-4 shrink-0 w-full md:w-auto justify-between md:justify-end border-t md:border-t-0 pt-3 md:pt-0 border-border-rule">
                    {isLive && ev.metrics ? (
                      <div className="text-right font-mono text-xs">
                        <div className="text-semantic-success font-bold flex items-center gap-1 justify-end">
                          <span className="w-1.5 h-1.5 rounded-full bg-semantic-success animate-ping" />
                          <span>LIVE TELEMETRY</span>
                        </div>
                        <div className="text-ink-primary font-bold text-sm">
                          {ev.metrics.views.toLocaleString()} views
                        </div>
                        <div className="text-[10px] text-ink-secondary">
                          {ev.metrics.likes} likes • {ev.metrics.shares} shares • {ev.metrics.engagementRate} CTR
                        </div>
                      </div>
                    ) : (
                      <div className="text-right font-mono text-xs">
                        <div className="text-brand-indigo font-bold flex items-center gap-1 justify-end">
                          <Clock className="w-3 h-3" />
                          <span>SCHEDULED</span>
                        </div>
                        <div className="text-ink-primary font-bold">
                          {ev.aiForecast?.predictedReach || '15K - 25K'} Reach
                        </div>
                        <div className="text-[10px] text-accent-terracotta font-bold flex items-center gap-1 justify-end">
                          <TrendingUp className="w-3 h-3 text-brand-indigo" />
                          <span>{ev.aiForecast?.peakMatchScore || 95}% Peak Match</span>
                        </div>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      {ev.liveUrl ? (
                        <a
                          href={ev.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          title="Open live post on social web"
                          className="px-3 py-1.5 bg-paper-canvas border border-border-rule hover:border-brand-indigo text-brand-indigo rounded-editorial text-xs font-mono font-bold flex items-center gap-1.5 transition-colors shadow-2xs"
                        >
                          <span>Live</span>
                        </a>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEventInspector(ev);
                          }}
                          className="px-3 py-1.5 bg-paper-canvas border border-border-rule hover:border-brand-indigo text-ink-primary rounded-editorial text-xs font-mono flex items-center gap-1.5 transition-colors"
                        >
                          <span>Inspect</span>
                          <ChevronRight className="w-3 h-3 text-ink-muted" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SLIDE-OVER EVENT INSPECTOR & RESCHEDULER DRAWER */}
      {selectedEvent && (
        <div 
          onClick={() => setSelectedEvent(null)}
          className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-xs animate-in fade-in cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl bg-paper-canvas border-l border-border-rule h-full shadow-2xl flex flex-col justify-between overflow-y-auto animate-in slide-in-from-right duration-200 cursor-default"
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-border-rule bg-paper-raised flex items-start justify-between">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-mono border ${WORKSPACE_CONFIG[selectedEvent.workspace].color}`}>
                    <Sticker name={WORKSPACE_CONFIG[selectedEvent.workspace].sticker} size="xs" inline />
                    <span>{WORKSPACE_CONFIG[selectedEvent.workspace].name}</span>
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold border border-border-rule bg-paper-canvas flex items-center gap-1.5 shadow-2xs">
                    <SocialPlatformIcon platform={selectedEvent.platform} format={selectedEvent.format} size={15} />
                    <span>{getPlatformBadge(selectedEvent.platform).name}</span>
                  </span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${getFormatBadge(selectedEvent.format).color}`}>
                    {getFormatBadge(selectedEvent.format).label}
                  </span>
                  {selectedEvent.status === 'PUBLISHED' ? (
                    <span className="px-2 py-0.5 rounded bg-semantic-success/15 text-semantic-success text-[10px] font-mono font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-semantic-success animate-ping" />
                      <span>LIVE ON WEB</span>
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-brand-indigo/15 text-brand-indigo text-[10px] font-mono font-bold flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      <span>SCHEDULED</span>
                    </span>
                  )}
                </div>
                <h3 className="font-serif text-xl font-bold text-ink-primary leading-tight">
                  {selectedEvent.title}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsQuickEditing(!isQuickEditing)}
                  className={`px-2.5 py-1.5 rounded-editorial text-xs font-mono font-semibold border transition-all flex items-center gap-1.5 cursor-pointer ${
                    isQuickEditing
                      ? 'bg-brand-indigo text-white border-brand-indigo shadow-xs'
                      : 'bg-paper-canvas hover:bg-paper-subtle text-ink-primary border-border-rule'
                  }`}
                  title={locale === 'en' ? 'Quickly edit title, caption and schedule in this modal' : 'แก้ไขหัวข้อ, แคปชัน และกำหนดเวลาด่วนในหน้าต่างนี้'}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{isQuickEditing ? (locale === 'en' ? 'Preview Mode' : 'โหมดพรีวิว') : (locale === 'en' ? 'Quick Edit' : 'แก้ไขด่วน')}</span>
                </button>
                <span className="text-[10px] font-mono text-ink-muted border border-border-rule px-1.5 py-0.5 rounded hidden sm:inline-block">
                  ESC
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedEvent(null)}
                  className="p-1.5 rounded-editorial border border-border-rule hover:bg-paper-subtle text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
                  title={locale === 'en' ? 'Close window (ESC or click outside)' : 'ปิดหน้าต่าง (ESC หรือคลิกพื้นที่ด้านนอก)'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Drawer Body: Quick Edit Form vs Regular Visual Inspector */}
            {isQuickEditing ? (
              <div className="p-6 space-y-5 flex-1 bg-paper-canvas">
                <div className="p-3 bg-brand-indigo/10 border border-brand-indigo/30 rounded-editorial text-xs text-brand-indigo flex items-center justify-between">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Edit3 className="w-4 h-4" />
                    <span>{locale === 'en' ? 'In-Modal Quick Editor: Modify content and schedule instantly' : 'In-Modal Quick Editor: แก้ไขเนื้อหาและกำหนดเวลาได้ทันที'}</span>
                  </span>
                  <span className="text-[10px] font-mono">Real-time Calendar Sync</span>
                </div>

                {/* Edit Title */}
                <div>
                  <label className="block font-mono text-xs font-bold text-ink-primary uppercase tracking-wider mb-1.5">
                    {locale === 'en' ? 'Post Headline / Title' : 'Post Headline / Title (หัวข้อโพสต์)'}
                  </label>
                  <input
                    type="text"
                    value={quickEditTitle}
                    onChange={(e) => setQuickEditTitle(e.target.value)}
                    className="w-full px-3 py-2 bg-paper-raised border border-border-rule rounded-editorial font-serif text-sm font-bold text-ink-primary focus:outline-none focus:border-brand-indigo"
                    placeholder={locale === 'en' ? 'Enter post headline...' : 'ใส่หัวข้อโพสต์...'}
                  />
                </div>

                {/* Edit Caption */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block font-mono text-xs font-bold text-ink-primary uppercase tracking-wider">
                      {locale === 'en' ? 'Caption & Copywriting' : 'Caption & Copywriting (ข้อความแคปชัน)'}
                    </label>
                    <span className="text-[10px] font-mono text-ink-secondary">
                      {quickEditCaption.length} characters
                    </span>
                  </div>
                  <textarea
                    rows={6}
                    value={quickEditCaption}
                    onChange={(e) => setQuickEditCaption(e.target.value)}
                    className="w-full px-3 py-2 bg-paper-raised border border-border-rule rounded-editorial font-mono text-xs text-ink-primary leading-relaxed focus:outline-none focus:border-brand-indigo"
                    placeholder={locale === 'en' ? 'Write caption...' : 'เขียนแคปชัน...'}
                  />
                </div>

                {/* Edit Target Date & Time */}
                <div className="p-4 bg-paper-subtle border border-border-rule rounded-editorial space-y-3">
                  <div className="font-mono text-xs font-bold text-ink-secondary uppercase tracking-wider flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-indigo" />
                    <span>{locale === 'en' ? 'Schedule Date & Time' : 'Schedule Date & Time (วันและเวลาที่เผยแพร่)'}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <CustomDatePicker
                      label={locale === 'en' ? 'Publishing Date' : 'วันที่เผยแพร่'}
                      value={rescheduleDate}
                      onChange={(d) => setRescheduleDate(d)}
                      size="sm"
                      showPresets={true}
                    />
                    <CustomTimePicker
                      label={locale === 'en' ? 'Publishing Time (Peak Slots)' : 'เวลาเผยแพร่'}
                      value={rescheduleTime}
                      onChange={(t) => setRescheduleTime(t)}
                      size="sm"
                      showPeakSlots={true}
                      format24
                    />
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="pt-3 border-t border-border-rule flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleSaveQuickEdit}
                    className="flex-1 py-2.5 bg-brand-indigo hover:bg-brand-indigo-hover text-white font-mono text-xs font-semibold rounded-editorial transition-all shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>{locale === 'en' ? 'Save Changes' : 'บันทึกการแก้ไข'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickEditTitle(selectedEvent.title);
                      setQuickEditCaption(selectedEvent.caption);
                      setRescheduleDate(selectedEvent.dateStr);
                      setRescheduleTime(selectedEvent.timeStr);
                      setIsQuickEditing(false);
                    }}
                    className="px-4 py-2.5 bg-paper-canvas border border-border-rule hover:bg-paper-subtle text-ink-secondary hover:text-ink-primary font-mono text-xs rounded-editorial transition-colors cursor-pointer"
                  >
                    {locale === 'en' ? 'Cancel' : 'ยกเลิก'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-6 flex-1">
              {/* Preview Mode Switcher */}
              <div className="flex items-center justify-between border-b border-border-rule pb-3">
                <div className="font-mono text-xs font-bold text-ink-secondary uppercase tracking-wider">
                  Post Visual & Technical Spec
                </div>
                <div className="flex items-center gap-1 bg-paper-subtle border border-border-rule rounded-editorial p-0.5 font-mono text-[11px]">
                  <button
                    onClick={() => setPreviewDeviceMode('MOBILE')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                      previewDeviceMode === 'MOBILE'
                        ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                        : 'text-ink-secondary'
                    }`}
                  >
                    <Smartphone className="w-3 h-3" />
                    <span>Phone Mockup</span>
                  </button>
                  <button
                    onClick={() => setPreviewDeviceMode('DATA')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded transition-colors ${
                      previewDeviceMode === 'DATA'
                        ? 'bg-paper-canvas text-brand-indigo font-bold shadow-2xs'
                        : 'text-ink-secondary'
                    }`}
                  >
                    <BarChart3 className="w-3 h-3" />
                    <span>Telemetry & Spec</span>
                  </button>
                </div>
              </div>

              {/* Mobile Mockup Preview */}
              {previewDeviceMode === 'MOBILE' ? (
                <div className="flex justify-center py-2">
                  <div className="w-[300px] rounded-[32px] border-4 border-ink-primary/80 bg-black p-2.5 shadow-xl text-white font-sans relative overflow-hidden">
                    {/* Phone Notch */}
                    <div className="w-24 h-4 bg-ink-primary/90 rounded-b-xl mx-auto mb-2 flex items-center justify-center">
                      <div className="w-2 h-2 rounded-full bg-ink-muted/30" />
                    </div>

                    {/* Phone Header */}
                    <div className="flex items-center justify-between px-2 mb-2 text-[10px] text-gray-300">
                      <div className="flex items-center gap-1.5">
                        <div className="w-5 h-5 rounded-full bg-gradient-to-tr from-brand-indigo to-accent-terracotta flex items-center justify-center text-[9px] font-bold">
                          {selectedEvent.handle.charAt(1) || 'R'}
                        </div>
                        <span className="font-semibold text-white truncate max-w-[120px]">{selectedEvent.handle}</span>
                      </div>
                      <span className="text-[9px] text-gray-400">{selectedEvent.timeStr}</span>
                    </div>

                    {/* Post Format Canvas */}
                    {selectedEvent.format === 'STORY' ? (
                      /* 9:16 Vertical Story Mockup with Link Sticker */
                      <div className="w-full aspect-[9/16] rounded-2xl bg-gradient-to-b from-gray-900 via-neutral-900 to-black relative flex flex-col justify-between p-3 overflow-hidden border border-white/10">
                        {selectedEvent.previewImage && (
                          <img
                            src={selectedEvent.previewImage}
                            alt="Story Preview"
                            className="absolute inset-0 w-full h-full object-cover opacity-65"
                          />
                        )}
                        <div className="relative z-10 space-y-1">
                          <div className="h-1 bg-white/30 rounded-full overflow-hidden">
                            <div className="w-2/3 h-full bg-white" />
                          </div>
                          <span className="inline-block px-2 py-0.5 rounded bg-black/60 backdrop-blur-md text-[9px] font-mono text-white">
                            24h Ephemeral Story
                          </span>
                        </div>

                        {/* Interactive Link Sticker */}
                        {selectedEvent.storyLinkUrl && (
                          <div className="relative z-10 self-center my-auto animate-bounce duration-1000">
                            <a
                              href={selectedEvent.storyLinkUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-3.5 py-2 rounded-full bg-white text-ink-primary font-bold text-xs shadow-lg flex items-center gap-1.5 border border-white/50 hover:scale-105 transition-transform"
                            >
                              <Link2 className="w-3.5 h-3.5 text-accent-terracotta" />
                              <span className="truncate max-w-[160px]">
                                {selectedEvent.storyLinkText || 'Visit Destination Link'}
                              </span>
                            </a>
                          </div>
                        )}

                        <div className="relative z-10 bg-black/70 backdrop-blur-md p-2 rounded-xl text-[10px] text-gray-200">
                          <p className="line-clamp-2">{locale === 'en' ? (selectedEvent.captionEn || selectedEvent.caption) : selectedEvent.caption}</p>
                        </div>
                      </div>
                    ) : (
                      /* Feed Post / Reel Mockup */
                      <div className="space-y-2">
                        <div className="w-full aspect-square rounded-xl bg-neutral-900 overflow-hidden relative border border-white/10">
                          {selectedEvent.previewImage ? (
                            <img
                              src={selectedEvent.previewImage}
                              alt="Feed Preview"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-500 font-mono text-xs">
                              Media Asset Canvas
                            </div>
                          )}
                          <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/70 font-mono text-[9px]">
                            {selectedEvent.durationOrPhotos}
                          </div>
                        </div>

                        <div className="px-1 text-[10px] space-y-1">
                          <p className="text-gray-200 line-clamp-3">
                            <strong className="text-white mr-1">{selectedEvent.handle}</strong>
                            {locale === 'en' ? (selectedEvent.captionEn || selectedEvent.caption) : selectedEvent.caption}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Data & Telemetry Spec */
                <div className="space-y-4 font-mono text-xs">
                  {selectedEvent.status === 'PUBLISHED' && selectedEvent.metrics ? (
                    <div className="p-4 bg-paper-raised border border-semantic-success/30 rounded-card space-y-3">
                      <div className="flex items-center justify-between text-semantic-success font-bold text-[11px]">
                        <span>REAL-TIME AUDIENCE TELEMETRY</span>
                        <Radio className="w-3.5 h-3.5 animate-pulse" />
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-ink-primary">
                        <div className="p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-[10px] text-ink-secondary block">Impressions / Views</span>
                          <span className="text-base font-bold">{selectedEvent.metrics.views.toLocaleString()}</span>
                        </div>
                        <div className="p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-[10px] text-ink-secondary block">Likes / Reactions</span>
                          <span className="text-base font-bold">{selectedEvent.metrics.likes.toLocaleString()}</span>
                        </div>
                        <div className="p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-[10px] text-ink-secondary block">Comments / Replies</span>
                          <span className="text-base font-bold">{selectedEvent.metrics.comments}</span>
                        </div>
                        <div className="p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-[10px] text-ink-secondary block">Shares / Reposts</span>
                          <span className="text-base font-bold">{selectedEvent.metrics.shares}</span>
                        </div>
                      </div>
                      {selectedEvent.metrics.clicks && (
                        <div className="p-2 rounded bg-semantic-success/10 border border-semantic-success/20 flex items-center justify-between text-semantic-success font-bold text-[11px]">
                          <span>Link Sticker Clicks:</span>
                          <span>{selectedEvent.metrics.clicks} Clicks ({selectedEvent.metrics.engagementRate} CTR)</span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 bg-paper-raised border border-border-rule rounded-card space-y-3">
                      <div className="flex items-center justify-between text-brand-indigo font-bold text-[11px]">
                        <span>AI PREDICTIVE CADENCE AUDIT</span>
                        <Sparkles className="w-3.5 h-3.5" />
                      </div>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-ink-secondary">Predicted Impressions:</span>
                          <span className="font-bold text-ink-primary">{selectedEvent.aiForecast?.predictedReach || '20K - 35K'}</span>
                        </div>
                        <div className="flex items-center justify-between p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-ink-secondary">Peak Hour Window Match:</span>
                          <span className="font-bold text-accent-terracotta flex items-center gap-1">
                            <TrendingUp className="w-3 h-3 text-accent-terracotta" />
                            <span>{selectedEvent.aiForecast?.peakMatchScore || 95}% Match</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between p-2 rounded bg-paper-canvas border border-border-rule">
                          <span className="text-ink-secondary">Cross-Format Synergy:</span>
                          <span className="font-bold text-brand-indigo">{selectedEvent.aiForecast?.synergyScore || 'Standard Syndication'}</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Direct Live Links Directory */}
                  <div className="p-4 bg-paper-raised border border-border-rule rounded-card space-y-2">
                    <span className="font-bold text-ink-primary text-[11px] block">LIVE WEB DESTINATIONS & URLS</span>
                    {selectedEvent.liveUrl ? (
                      <a
                        href={selectedEvent.liveUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded bg-paper-canvas border border-brand-indigo/40 hover:border-brand-indigo text-brand-indigo font-bold flex items-center justify-between transition-colors shadow-2xs"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <SocialPlatformIcon platform={selectedEvent.platform} format={selectedEvent.format} size={18} />
                          <span className="truncate">{selectedEvent.liveUrl}</span>
                        </span>
                        <span className="text-[10px] shrink-0 font-mono">Open Live</span>
                      </a>
                    ) : (
                      <div className="text-[11px] text-ink-muted italic">
                        Post is scheduled. Live URL will be provisioned by provider adapter upon release.
                      </div>
                    )}

                    {selectedEvent.websiteUrl && (
                      <a
                        href={selectedEvent.websiteUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded bg-paper-canvas border border-emerald-300 hover:border-emerald-500 text-emerald-900 font-bold flex items-center justify-between transition-colors shadow-2xs"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <WebsiteLogo size={18} />
                          <span className="truncate">{selectedEvent.websiteUrl}</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 shrink-0 font-mono">Landing Page</span>
                      </a>
                    )}

                    {selectedEvent.storyLinkUrl && (
                      <a
                        href={selectedEvent.storyLinkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="p-2 rounded bg-paper-canvas border border-accent-terracotta/40 hover:border-accent-terracotta text-accent-terracotta font-bold flex items-center justify-between transition-colors shadow-2xs"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <InstagramStoryLogo size={18} />
                          <span className="truncate">Sticker: {selectedEvent.storyLinkUrl}</span>
                        </span>
                        <span className="text-[10px] shrink-0">Test Sticker</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Caption Box & Copy Action */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-ink-secondary">POST CAPTION & HASHTAGS</span>
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedEvent.caption);
                      showToast(locale === 'en' ? '✓ Copied caption to clipboard!' : '✓ คัดลอกแคปชันลงในคลิปบอร์ดแล้ว!');
                    }}
                    className="flex items-center gap-1 font-mono text-[11px] text-brand-indigo hover:underline"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Copy Caption</span>
                  </button>
                </div>
                <div className="p-3 bg-paper-raised border border-border-rule rounded-editorial text-xs font-sans text-ink-primary leading-relaxed whitespace-pre-wrap">
                  {selectedEvent.caption}
                </div>
              </div>

              {/* Interactive Rescheduler Form */}
              <div className="p-4 bg-paper-subtle border border-border-rule rounded-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-ink-primary flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-brand-indigo" />
                    <span>Reschedule Dispatch Date & Time</span>
                  </span>
                  <span className="font-mono text-[10px] text-ink-secondary">Timezone: Asia/Bangkok</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <CustomDatePicker
                      label={locale === 'en' ? 'Publishing Date' : 'Date (วันที่จะเผยแพร่)'}
                      value={rescheduleDate}
                      onChange={(d) => setRescheduleDate(d)}
                      size="sm"
                      showPresets={true}
                    />
                  </div>
                  <div>
                    <CustomTimePicker
                      label={locale === 'en' ? 'Publishing Time' : 'Time (เวลาที่ต้องการ)'}
                      value={rescheduleTime}
                      onChange={(t) => setRescheduleTime(t)}
                      size="sm"
                      showPeakSlots={true}
                      format24
                    />
                  </div>
                </div>

                <button
                  onClick={handleSaveReschedule}
                  className="w-full py-2 bg-brand-indigo text-white font-mono text-xs font-semibold rounded-editorial hover:bg-brand-indigo-hover transition-colors shadow-2xs"
                >
                  Save Schedule Change
                </button>
              </div>
            </div>
            )}

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-border-rule bg-paper-raised flex items-center justify-between">
              <Link
                href={`/create?id=${selectedEvent.id}`}
                className="px-4 py-2 bg-paper-canvas border border-border-rule hover:border-brand-indigo text-ink-primary text-xs font-semibold rounded-editorial transition-colors flex items-center gap-1.5"
              >
                <span>Edit in Studio Desk</span>
                <ArrowRight className="w-3.5 h-3.5 text-ink-secondary" />
              </Link>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    showToast(locale === 'en' ? `✓ Duplicated "${selectedEvent.title}".` : `✓ ทำซ้ำโพสต์ "${selectedEvent.title}" เรียบร้อยแล้ว`);
                    setSelectedEvent(null);
                  }}
                  className="px-3 py-2 bg-paper-subtle border border-border-rule hover:bg-paper-canvas text-ink-secondary hover:text-ink-primary text-xs font-mono rounded-editorial transition-colors"
                >
                  Duplicate
                </button>
                <button
                  onClick={() => {
                    const filtered = events.filter((e) => e.id !== selectedEvent.id);
                    setEvents(filtered);
                    setSelectedEvent(null);
                    showToast(locale === 'en' ? '✓ Removed dispatch from calendar.' : '✓ ลบโพสต์ออกจากปฏิทินแล้ว');
                  }}
                  className="px-3 py-2 text-semantic-error hover:bg-semantic-error/10 text-xs font-mono rounded-editorial transition-colors"
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* DAY DISPATCHES OVERVIEW MODAL (เมื่อกดปุ่ม +more หรือตัวเลขวัน) */}
      {dayModal && (
        <div 
          onClick={() => setDayModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-paper-canvas border border-border-rule rounded-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 max-h-[85vh] flex flex-col cursor-default"
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-border-rule bg-paper-raised flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-brand-indigo/10 flex items-center justify-center text-brand-indigo">
                  <CalendarIcon className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-serif font-bold text-lg text-ink-primary">
                      {formatCalendarDate(dayModal.dateStr, { ...shortDate, year: 'numeric' })}
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-brand-indigo/10 text-brand-indigo font-mono text-[11px] font-bold">
                      {dayModal.events.length} Posts
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-ink-secondary">
                    {locale === 'en' ? 'Daily Publishing Schedule & History' : 'กำหนดการและประวัติการเผยแพร่ประจำวัน'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDayModal(null);
                    openQuickSchedule(dayModal.dateStr);
                  }}
                  className="px-2.5 py-1.5 rounded-editorial bg-brand-indigo/10 hover:bg-brand-indigo/20 text-brand-indigo font-mono text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Add Post</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDayModal(null)}
                  className="p-1.5 rounded-editorial border border-border-rule hover:bg-paper-subtle text-ink-secondary hover:text-ink-primary transition-colors cursor-pointer"
                  title={locale === 'en' ? 'Close window (ESC or click outside)' : 'ปิดหน้าต่าง (ESC หรือคลิกพื้นที่ด้านนอก)'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Body: List of all events on this day */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1 divide-y divide-border-rule/60">
              {dayModal.events.map((ev) => {
                const plat = getPlatformBadge(ev.platform);
                const fmt = getFormatBadge(ev.format);
                const isLive = ev.status === 'PUBLISHED';

                return (
                  <div 
                    key={ev.id} 
                    className="pt-3 first:pt-0 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 group/item hover:bg-paper-subtle/50 p-2 rounded-editorial transition-colors"
                  >
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      {/* Thumbnail or platform avatar */}
                      <div className="w-14 h-14 rounded-editorial bg-neutral-900 border border-border-rule overflow-hidden shrink-0 relative">
                        {ev.previewImage ? (
                          <img
                            src={ev.previewImage}
                            alt={ev.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-paper-subtle text-ink-muted">
                            <SocialPlatformIcon platform={ev.platform} format={ev.format} size={20} />
                          </div>
                        )}
                        <div className="absolute bottom-1 right-1 bg-black/70 rounded p-0.5">
                          <SocialPlatformIcon platform={ev.platform} format={ev.format} size={11} />
                        </div>
                      </div>

                      {/* Info */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="font-mono text-xs font-bold text-ink-primary flex items-center gap-1">
                            <Clock className="w-3 h-3 text-ink-secondary" />
                            <span>{ev.timeStr}</span>
                          </span>
                          <span className={`px-1.5 py-0.2 rounded text-[9px] font-mono font-bold ${fmt.color}`}>
                            {fmt.label}
                          </span>
                          <span className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-mono border ${WORKSPACE_CONFIG[ev.workspace].color}`}>
                            <Sticker name={WORKSPACE_CONFIG[ev.workspace].sticker} size="xs" inline />
                            <span>{WORKSPACE_CONFIG[ev.workspace].name}</span>
                          </span>
                          {isLive ? (
                            <span className="px-1.5 py-0.2 rounded bg-semantic-success/15 text-semantic-success text-[9px] font-mono font-bold flex items-center gap-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-semantic-success animate-ping" />
                              <span>LIVE</span>
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.2 rounded bg-brand-indigo/15 text-brand-indigo text-[9px] font-mono font-bold">
                              SCHEDULED
                            </span>
                          )}
                        </div>

                        <h4 className="font-serif font-bold text-sm text-ink-primary truncate">
                          {ev.title}
                        </h4>

                        <p className="text-[11px] text-ink-secondary line-clamp-1 mt-0.5 font-sans">
                          {ev.caption}
                        </p>

                        {/* Live links and Sticker hints */}
                        <div className="flex flex-wrap items-center gap-2 mt-1 font-mono text-[10px]">
                          {ev.liveUrl && (
                            <a
                              href={ev.liveUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-brand-indigo font-bold hover:underline flex items-center gap-0.5"
                            >
                              <span>View live on {plat.name}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </a>
                          )}
                          {ev.storyLinkUrl && (
                            <span className="text-accent-terracotta flex items-center gap-0.5">
                              <Link2 className="w-2.5 h-2.5" />
                              <span>Sticker: {ev.storyLinkText || 'Attached'}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={() => {
                          setDayModal(null);
                          handleOpenEventInspector(ev);
                        }}
                        className="px-3 py-1.5 rounded-editorial bg-paper-canvas border border-border-rule hover:border-brand-indigo hover:text-brand-indigo font-mono text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-2xs"
                      >
                        <span>Inspect & Edit</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-border-rule bg-paper-raised flex items-center justify-between shrink-0">
              <span className="text-[11px] font-mono text-ink-secondary">
                {locale === 'en' ? <>Click <strong>Inspect & Edit</strong> to preview mobile mockup or reschedule dispatch.</> : <>กดปุ่ม <strong>Inspect & Edit</strong> เพื่อเปิดดู Mockup มือถือ หรือเปลี่ยนเวลาเผยแพร่</>}
              </span>
              <button
                type="button"
                onClick={() => setDayModal(null)}
                className="px-4 py-1.5 rounded-editorial border border-border-rule bg-paper-canvas hover:bg-paper-subtle text-ink-secondary hover:text-ink-primary font-mono text-xs cursor-pointer transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK SCHEDULE MODAL */}
      {quickScheduleModal?.isOpen && (
        <div 
          onClick={() => setQuickScheduleModal(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-paper-canvas border border-border-rule rounded-card shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150 cursor-default"
          >
            <div className="p-5 border-b border-border-rule bg-paper-raised flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-full bg-brand-indigo/10 flex items-center justify-center text-brand-indigo">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif font-bold text-base text-ink-primary">
                    Quick Dispatch Scheduler
                  </h3>
                  <p className="text-[11px] font-mono text-ink-secondary">
                    {formatCalendarDate(quickScheduleModal.dateStr, { ...shortDate, year: 'numeric' })} · {quickScheduleModal.timeStr}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setQuickScheduleModal(null)}
                className="p-1 rounded-editorial border border-border-rule hover:bg-paper-subtle text-ink-secondary"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleQuickScheduleSubmit} className="p-5 space-y-4 text-xs">
              {/* Workspace Selector */}
              <div>
                <label className="block font-mono text-[11px] text-ink-secondary mb-1">Target Workspace</label>
                <select
                  value={quickScheduleModal.workspace}
                  onChange={(e) =>
                    setQuickScheduleModal({
                      ...quickScheduleModal,
                      workspace: e.target.value as any,
                    })
                  }
                  className="w-full px-3 py-2 bg-paper-canvas border border-border-rule rounded-editorial font-mono text-xs text-ink-primary focus:outline-hidden focus:border-brand-indigo"
                >
                  <option value="CAPITAL_ONE">Main Studio</option>
                  <option value="ACME_CREATOR">Creator Hub</option>
                  <option value="RETZPOST">RetzPost Software</option>
                  <option value="COFFEE_CRAFT">Coffee Craft BKK</option>
                </select>
              </div>

              {/* Title Input */}
              <div>
                <label className="block font-mono text-[11px] text-ink-secondary mb-1">Working Campaign Title</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Masterclass Behind-the-Scenes Reel"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-paper-canvas border border-border-rule rounded-editorial font-serif text-sm text-ink-primary placeholder:text-ink-muted focus:outline-hidden focus:border-brand-indigo"
                />
              </div>

              {/* Platform & Format Grid */}
              <div className="space-y-3">
                <div>
                  <label className="block font-mono text-[11px] text-ink-secondary mb-1.5">
                    {locale === 'en' ? 'Channel Platform (select destination for this dispatch)' : 'Channel Platform (เลือกเฉพาะช่องทางที่ต้องการใช้ในโพสต์นี้)'}
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'FACEBOOK', label: 'Facebook' },
                      { id: 'INSTAGRAM', label: 'Instagram' },
                      { id: 'YOUTUBE', label: 'YouTube' },
                      { id: 'TIKTOK', label: 'TikTok' },
                    ].map((p) => {
                      const isSelected = quickPlatform === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setQuickPlatform(p.id as any)}
                          className={`flex items-center gap-2 p-2 rounded-editorial border text-xs font-mono transition-all ${
                            isSelected
                              ? 'bg-paper-canvas border-brand-indigo font-bold text-brand-indigo shadow-xs ring-1 ring-brand-indigo/30'
                              : 'bg-paper-subtle/80 border-border-rule text-ink-secondary hover:text-ink-primary hover:bg-paper-canvas'
                          }`}
                        >
                          <SocialPlatformIcon platform={p.id} size={16} />
                          <span className="truncate">{p.label}</span>
                          {isSelected && <Check className="w-3 h-3 ml-auto text-brand-indigo shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block font-mono text-[11px] text-ink-secondary mb-1">Post Format</label>
                  <CustomDropdown
                    options={[
                      { value: 'FEED_POST', label: 'Feed Post / Photo Album', badge: 'Feed' },
                      { value: 'STORY', label: locale === 'en' ? '24h Story (supports Link Sticker)' : '24h Story (รองรับ Link Sticker)', badge: 'Story' },
                      { value: 'VIDEO_REEL', label: 'Video Reel / Shorts (9:16)', badge: 'Reel' },
                    ]}
                    value={quickFormat}
                    onChange={(val) => setQuickFormat(val as any)}
                    size="sm"
                  />
                </div>
              </div>

              {/* Story Link Sticker (Only if format is Story) */}
              {quickFormat === 'STORY' && (
                <div className="p-3 bg-accent-terracotta/5 border border-accent-terracotta/20 rounded-editorial space-y-1">
                  <label className="block font-mono text-[10px] font-bold text-accent-terracotta flex items-center gap-1">
                    <Link2 className="w-3 h-3" />
                    <span>Story Interactive Link Sticker Destination URL</span>
                  </label>
                  <input
                    type="url"
                    placeholder="https://retzpost.io/showcase/ep04"
                    value={quickLinkSticker}
                    onChange={(e) => setQuickLinkSticker(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-paper-canvas border border-border-rule rounded-editorial font-mono text-xs text-ink-primary focus:outline-hidden focus:border-accent-terracotta"
                  />
                  <span className="text-[10px] text-ink-muted font-mono block">
                    Sticker will be placed at coordinates (0.5, 0.7) on Instagram & Facebook Stories.
                  </span>
                </div>
              )}

              {/* Custom Time Picker with Bangkok Peak Slots */}
              <div>
                <CustomTimePicker
                  label={locale === 'en' ? 'Dispatch Time (UTC+7)' : 'Dispatch Time (เวลาที่จะเผยแพร่ UTC+7)'}
                  value={quickScheduleModal.timeStr}
                  onChange={(t) =>
                    setQuickScheduleModal({
                      ...quickScheduleModal,
                      timeStr: t,
                    })
                  }
                  size="sm"
                  showPeakSlots={true}
                  format24
                />
              </div>

              {/* Submit / Cancel */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border-rule">
                <button
                  type="button"
                  onClick={() => setQuickScheduleModal(null)}
                  className="px-4 py-2 border border-border-rule rounded-editorial font-mono text-ink-secondary hover:text-ink-primary"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-brand-indigo hover:bg-brand-indigo-hover text-white rounded-editorial font-semibold transition-colors shadow-xs"
                >
                  Add to Calendar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
