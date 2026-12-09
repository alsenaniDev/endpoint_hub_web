import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LangService } from '../../core/services/lang.service';

@Component({
  selector: 'app-public-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './public-landing.component.html',
  styleUrls: ['./public-landing.component.scss']
})
export class PublicLandingComponent {
  readonly language = inject(LangService);
  readonly features = [
    { icon: 'pi pi-sitemap', en: 'One API workspace', ar: 'مساحة موحدة لواجهات API', enText: 'Bring services, endpoints and environments together in one organized workspace.', arText: 'اجمع الخدمات ونقاط النهاية والبيئات في مساحة عمل واحدة ومنظمة.' },
    { icon: 'pi pi-play-circle', en: 'Environment-aware testing', ar: 'اختبار حسب البيئة', enText: 'Run and inspect requests across development, testing and production environments.', arText: 'نفّذ الطلبات وافحصها عبر بيئات التطوير والاختبار والإنتاج.' },
    { icon: 'pi pi-key', en: 'Authentication profiles', ar: 'ملفات المصادقة', enText: 'Manage reusable authentication profiles with permission-aware access.', arText: 'أدر ملفات مصادقة قابلة لإعادة الاستخدام مع تحكم دقيق بالصلاحيات.' },
    { icon: 'pi pi-sync', en: 'Swagger synchronization', ar: 'مزامنة Swagger', enText: 'Keep API definitions aligned and automate recurring synchronization.', arText: 'حافظ على توافق تعريفات API وأتمت عمليات المزامنة الدورية.' },
    { icon: 'pi pi-shield', en: 'Governance & visibility', ar: 'الحوكمة والوضوح', enText: 'Understand API changes, execution history and governance standards.', arText: 'تابع تغييرات API وسجل التنفيذ ومعايير الحوكمة.' },
    { icon: 'pi pi-users', en: 'Team collaboration', ar: 'تعاون الفرق', enText: 'Work across organizations with roles and tenant-level permissions.', arText: 'اعمل ضمن مؤسسات متعددة مع أدوار وصلاحيات مستقلة.' }
  ];
  readonly plans = [
    { key: 'Free', en: 'Start exploring', ar: 'ابدأ الاستكشاف', enText: 'One team, one system and one environment, with a built-in Swagger demo. No external API needed.', arText: 'فريق واحد ونظام واحد وبيئة واحدة مع Swagger تجريبي مدمج، بدون اتصال بواجهة خارجية.', ctaEn: 'Get started', ctaAr: 'ابدأ الآن' },
    { key: 'Starter', en: 'For small teams', ar: 'للفرق الصغيرة', enText: 'A practical starting point for teams organizing their APIs.', arText: 'بداية عملية للفرق التي تنظم واجهات API.', ctaEn: 'Join the launch list', ctaAr: 'انضم لقائمة الإطلاق' },
    { key: 'Professional', en: 'For growing teams', ar: 'للفرق المتنامية', enText: 'More room for collaboration, automation and API operations.', arText: 'مساحة أكبر للتعاون والأتمتة وعمليات API.', ctaEn: 'Join the launch list', ctaAr: 'انضم لقائمة الإطلاق' },
    { key: 'Business', en: 'For established teams', ar: 'للشركات والفرق الكبيرة', enText: 'Advanced controls and capacity for business-critical workflows.', arText: 'تحكم وسعة أكبر لسير العمل الحيوي للأعمال.', ctaEn: 'Talk to sales', ctaAr: 'تواصل معنا' },
    { key: 'Enterprise', en: 'For organizations', ar: 'للمؤسسات', enText: 'Tailored limits, onboarding and support for complex needs.', arText: 'حدود مخصصة وتهيئة ودعم للاحتياجات المتقدمة.', ctaEn: 'Talk to sales', ctaAr: 'تواصل مع المبيعات' }
  ];
  get isArabic(): boolean { return this.language.lang() === 'ar'; }
  toggleLanguage(): void { this.language.toggle(); }
}
