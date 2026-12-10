import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { DisplayPreferencesComponent } from '../../shared/components/display-preferences/display-preferences.component';
import { LangService } from '../../core/services/lang.service';

@Component({
  selector: 'app-public-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, DisplayPreferencesComponent],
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
    {
      key: 'free', name: { ar: 'المجانية', en: 'Free' },
      audience: { ar: 'للتجربة الأولى', en: 'For your first workspace' },
      detail: { ar: 'جرّب تنظيم واجهاتك بنفسك قبل ما تختار خطة لفريقك.', en: 'Try the core workflow before choosing a plan for your team.' },
      highlights: [
        { ar: 'ابدأ بفريق ونظام وبيئة', en: 'Set up a team, a system and an environment' },
        { ar: 'جرّب مزامنة Swagger على مصدر مدمج', en: 'Try Swagger sync with a built-in demo source' },
        { ar: 'استعرض نقاط النهاية في الكتالوج', en: 'Explore endpoints in the catalog' }
      ]
    },
    {
      key: 'starter', name: { ar: 'البداية', en: 'Starter' },
      audience: { ar: 'للفرق الصغيرة', en: 'For small teams' },
      detail: { ar: 'للانتقال من تجربة فردية إلى مساحة عمل لفريق صغير.', en: 'Move from exploring on your own to a shared team workspace.' },
      highlights: [{ ar: 'التركيز: تنظيم واجهات الفريق', en: 'Focus: keeping your team’s APIs organized' }]
    },
    {
      key: 'professional', name: { ar: 'الاحترافية', en: 'Professional' },
      audience: { ar: 'للفرق المتنامية', en: 'For growing teams' },
      detail: { ar: 'لما تزيد الأنظمة والبيئات ويصير تحديث تعريفات الواجهات جزءًا من عملكم اليومي.', en: 'For teams whose growing set of systems and environments needs a repeatable API update workflow.' },
      highlights: [{ ar: 'التركيز: التعاون وأتمتة التحديثات', en: 'Focus: collaboration and automated updates' }]
    },
    {
      key: 'business', name: { ar: 'الأعمال', en: 'Business' },
      audience: { ar: 'لعدة فرق داخل الجهة', en: 'For organizations with several teams' },
      detail: { ar: 'لجهات تحتاج تنسيقًا أوضح بين الفرق المسؤولة عن أنظمة مختلفة.', en: 'For organizations coordinating API work across multiple teams and systems.' },
      highlights: [{ ar: 'التركيز: الحوكمة وإدارة الوصول', en: 'Focus: governance and access management' }]
    },
    {
      key: 'enterprise', name: { ar: 'المؤسسات', en: 'Enterprise' },
      audience: { ar: 'للمتطلبات المؤسسية الخاصة', en: 'For specific enterprise requirements' },
      detail: { ar: 'للجهات التي تحتاج مناقشة متطلبات التشغيل والخصوصية والدعم قبل اختيار الخطة.', en: 'For organizations that need to discuss rollout, privacy and support requirements before choosing a plan.' },
      highlights: [{ ar: 'التركيز: متطلبات المؤسسة قبل التعاقد', en: 'Focus: understanding enterprise requirements first' }]
    }
  ];
  get isArabic(): boolean { return this.language.lang() === 'ar'; }
}
