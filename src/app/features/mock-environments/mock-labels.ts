export const copy = {
  "createPlanError": ["Your plan does not allow this Mock server creation.", "باقتك لا تسمح بإنشاء خادم Mock بهذا الإعداد."],
  "createForbidden": ["You do not have permission to create this Mock server, or the plan changed. Refresh the plan information.", "لا توجد صلاحية لإنشاء خادم Mock أو تغيرت الباقة. حدّث معلومات الباقة."],
  "createContractError": ["The OpenAPI contract or response configuration is invalid. Review the details below.", "عقد OpenAPI أو إعدادات الاستجابة غير صالحة. راجع التفاصيل أدناه."],
  "createConflict": ["The server limit or configuration changed. Refresh your plan limits and retry.", "تغير حد الخوادم أو الإعداد. حدّث حدود الباقة وأعد المحاولة."],
  "initialScenarioError": ["Server created but response settings could not be saved. Review and save the scenario before activation.","تم إنشاء الخادم، لكن تعذر حفظ إعدادات الاستجابة. راجع السيناريو واحفظه قبل التفعيل."],
  "quickActivate": ["Create and activate an unauthenticated public mock (synthetic data only)", "إنشاء وتفعيل خادم محاكاة عام بدون مصادقة (بيانات وهمية فقط)"],
  "quickActivationError": ["Server created, but activation failed. Review access settings and activate again.", "تم إنشاء الخادم لكن تعذر تفعيله. راجع إعدادات الوصول وأعد المحاولة."],
  "endpointUrl": ["Endpoint URL", "رابط نقطة النهاية"],
  "contractMode": ["Contract source","مصدر العقد"],
  "manualEndpoint": ["Define endpoint manually","تعريف نقطة نهاية يدويًا"],
  "pasteContract": ["Paste OpenAPI JSON","لصق عقد OpenAPI"],
  "uploadContract": ["Upload OpenAPI file","رفع ملف OpenAPI"],
  "endpointPath": ["Endpoint path","مسار نقطة النهاية"],
  "responseStatus": ["Response status","رمز الاستجابة"],
  "authentication": ["Authentication","المصادقة"],
  "noAuth": ["No authentication","بدون مصادقة"],
  "apiKeyHeader": ["API key header name","اسم ترويسة مفتاح API"],
  "requestDetails": ["Request parameters and body","معاملات الطلب ومحتواه"],
  "parameterSchema": ["Parameters (OpenAPI JSON array, optional)","المعاملات (مصفوفة OpenAPI JSON، اختياري)"],
  "requestSchema": ["Request body JSON Schema (optional)","بنية محتوى الطلب JSON (اختياري)"],
  "responseSchema": ["Response JSON Schema","بنية الاستجابة JSON"],
  "responseExample": ["Response example JSON (optional)","مثال الاستجابة JSON (اختياري)"],
  "invalidDraft": ["Check the method, path and JSON contract details.","تحقق من الطريقة والمسار وتفاصيل عقد JSON."],
  "title": [
    "Mock Servers",
    "خوادم المحاكاة"
  ],
  "description": [
    "Serve contract-based responses without accessing a real backend. Use synthetic data only, including in examples and custom JSON.",
    "قدّم استجابات مبنية على العقد دون الاتصال بخادم فعلي. استخدم بيانات اصطناعية فقط في الأمثلة وملفات JSON المخصّصة."
  ],
  "system": [
    "System",
    "النظام"
  ],
  "allSystems": [
    "All systems",
    "جميع الأنظمة"
  ],
  "chooseSystem": [
    "Select a system",
    "اختر نظامًا"
  ],
  "chooseEnvironment": [
    "Select a mock server",
    "اختر خادم المحاكاة"
  ],
  "loading": [
    "Loading mock environments…",
    "جارٍ تحميل خوادم المحاكاة."
  ],
  "loadError": [
    "Could not load mock environments. Check access and try again.",
    "تعذر تحميل خوادم المحاكاة. تحقق من صلاحياتك وحاول مجددًا."
  ],
  "retry": [
    "Retry",
    "إعادة المحاولة"
  ],
  "newEnvironment": [
    "New mock server",
    "خادم Mock جديد"
  ],
  "environment": [
    "Mock server",
    "خادم المحاكاة"
  ],
  "name": [
    "Name",
    "الاسم"
  ],
  "nameHint": [
    "e.g. Orders sandbox",
    "مثال: بيئة اختبار الطلبات"
  ],
  "document": [
    "OpenAPI / Swagger contract (JSON)",
    "عقد OpenAPI / Swagger ‏(JSON)"
  ],
  "uploadHint": [
    "Choose a JSON contract up to 2 MiB. New environments are disabled.",
    "اختر عقد JSON بحجم لا يتجاوز 2 ميبيبايت. تُنشأ البيئة معطلة."
  ],
  "invalidFile": [
    "Choose a valid OpenAPI or Swagger JSON file up to 2 MiB.",
    "اختر ملف OpenAPI أو Swagger بصيغة JSON صالحًا بحجم لا يتجاوز 2 ميبيبايت."
  ],
  "create": [
    "Create mock server",
    "إنشاء خادم المحاكاة"
  ],
  "cancel": [
    "Cancel",
    "إلغاء"
  ],
  "createError": [
    "Could not create the Mock server. The service returned an unexpected error.",
    "تعذر إنشاء خادم Mock بسبب خطأ غير متوقع. حاول مرة أخرى."
  ],
  "created": [
    "Mock server created. Activate it to use its URL.",
    "تم إنشاء الخادم. فعّله لاستخدام الرابط."
  ],
  "noEnvironments": [
    "No mock servers yet.",
    "لا توجد خوادم محاكاة بعد."
  ],
  "revision": [
    "Revision",
    "الإصدار"
  ],
  "operations": [
    "Operations",
    "العمليات"
  ],
  "enabled": [
    "Enabled",
    "مفعّلة"
  ],
  "disabled": [
    "Disabled",
    "معطّلة"
  ],
  "baseUrl": [
    "Base URL",
    "الرابط الأساسي"
  ],
  "copy": [
    "Copy",
    "نسخ"
  ],
  "copied": [
    "Copied.",
    "تم النسخ."
  ],
  "copyError": [
    "Copy failed. Select and copy the value manually.",
    "تعذّر النسخ. حدد القيمة وانسخها يدويًا."
  ],
  "contract": [
    "Download mock contract",
    "تنزيل عقد المحاكاة"
  ],
  "contractError": [
    "Could not download the mock contract.",
    "تعذّر تنزيل عقد المحاكاة."
  ],
  "noUrl": [
    "The server has not supplied a base URL for this environment.",
    "لم يوفّر الخادم رابطًا أساسيًا لهذه البيئة."
  ],
  "activation": [
    "Access and activation",
    "الوصول والتفعيل"
  ],
  "origins": [
    "Allowed web origins",
    "مصادر الويب المسموح بها"
  ],
  "originHint": [
    "Up to five exact origins, one per line. Use HTTPS or http://localhost with a port. No wildcards or paths.",
    "حتى خمسة مصادر محددة، واحد في كل سطر. استخدم HTTPS أو http://localhost مع منفذ، دون رموز شاملة أو مسارات."
  ],
  "originsError": [
    "Use exact origins without a trailing slash, path, or wildcard.",
    "أدخل مصادر محددة دون شرطة مائلة أخيرة أو مسار أو رمز شامل."
  ],
  "publicWarning": [
    "This contract contains anonymous operations. Anyone with the URL can call them once activated. Use synthetic data only.",
    "يحتوي العقد على عمليات دون مصادقة. يمكن لأي شخص لديه الرابط استخدامها بعد التفعيل. استخدم بيانات اصطناعية فقط."
  ],
  "publicConsent": [
    "I understand and allow anonymous access to these operations.",
    "أفهم ذلك وأسمح بالوصول دون مصادقة إلى هذه العمليات."
  ],
  "activate": [
    "Activate",
    "تفعيل"
  ],
  "updateAccess": [
    "Save access settings",
    "حفظ إعدادات الوصول"
  ],
  "deactivate": [
    "Disable",
    "تعطيل"
  ],
  "activationError": [
    "Could not update access. Check the contract, origins, and plan limits.",
    "تعذّر تحديث الوصول. تحقق من العقد والمصادر وحدود الباقة."
  ],
  "enabledNotice": [
    "Access settings saved. The environment is enabled.",
    "حُفظت إعدادات الوصول والبيئة مفعّلة."
  ],
  "disabledNotice": [
    "Environment disabled.",
    "عُطّلت البيئة."
  ],
  "delete": [
    "Delete environment",
    "حذف البيئة"
  ],
  "deleteConfirm": [
    "Delete this mock environment and disable its runtime URL?",
    "هل تريد حذف بيئة المحاكاة وتعطيل رابطها؟"
  ],
  "deleteError": [
    "Could not delete the environment.",
    "تعذّر حذف البيئة."
  ],
  "deleted": [
    "Environment deleted.",
    "حُذفت البيئة."
  ],
  "search": [
    "Search method, path, or summary",
    "ابحث بالطريقة أو المسار أو الوصف"
  ],
  "noOperations": [
    "No matching operations.",
    "لا توجد عمليات مطابقة."
  ],
  "chooseOperation": [
    "Choose an operation to edit its default response.",
    "اختر عملية لتعديل استجابتها الافتراضية."
  ],
  "scenario": [
    "Response scenarios",
    "سيناريوهات الاستجابة"
  ],
  "status": [
    "Documented HTTP status",
    "حالة HTTP الموثّقة"
  ],
  "chooseStatus": [
    "Choose a status",
    "اختر حالة"
  ],
  "source": [
    "Response source",
    "مصدر الاستجابة"
  ],
  "generated": [
    "Generated from schema",
    "مولّدة من المخطط"
  ],
  "example": [
    "Contract example",
    "مثال من العقد"
  ],
  "custom": [
    "Custom JSON",
    "JSON مخصّص"
  ],
  "delay": [
    "Response delay (ms)",
    "تأخير الاستجابة (مللي ثانية)"
  ],
  "media": [
    "Media type (optional)",
    "نوع الوسائط (اختياري)"
  ],
  "count": [
    "Array item count (optional)",
    "عدد عناصر المصفوفة (اختياري)"
  ],
  "countHint": [
    "Leave blank for a schema-based count. Enter 0 for an empty array, if permitted by the schema.",
    "اتركه فارغًا لاستخدام المخطط. أدخل 0 لمصفوفة فارغة إذا سمح المخطط بذلك."
  ],
  "paginate": [
    "Configure generated pagination",
    "إعداد تقسيم الصفحات المولّدة"
  ],
  "paginationHint": [
    "Map the exact query parameter names and response fields from your contract. This mode supports page-and-size pagination.",
    "طابق أسماء معاملات الاستعلام وحقول الاستجابة مع العقد. يدعم هذا الوضع رقم الصفحة وحجمها."
  ],
  "items": [
    "Items JSON pointer",
    "مؤشر JSON للعناصر"
  ],
  "itemSchema": [
    "Item schema pointer (optional)",
    "مؤشر مخطط العنصر (اختياري)"
  ],
  "pageParameter": [
    "Page query parameter",
    "معامل الصفحة"
  ],
  "sizeParameter": [
    "Size query parameter",
    "معامل حجم الصفحة"
  ],
  "totalRecords": [
    "Total records",
    "إجمالي السجلات"
  ],
  "defaultPage": [
    "Default page",
    "الصفحة الافتراضية"
  ],
  "defaultPageSize": [
    "Default page size",
    "حجم الصفحة الافتراضي"
  ],
  "totalCount": [
    "Total-count pointer (optional)",
    "مؤشر إجمالي السجلات (اختياري)"
  ],
  "pageNumber": [
    "Page-number pointer (optional)",
    "مؤشر رقم الصفحة (اختياري)"
  ],
  "pageSize": [
    "Page-size pointer (optional)",
    "مؤشر حجم الصفحة (اختياري)"
  ],
  "totalPages": [
    "Total-pages pointer (optional)",
    "مؤشر عدد الصفحات (اختياري)"
  ],
  "save": [
    "Save scenario",
    "حفظ السيناريو"
  ],
  "saveError": [
    "Could not save the scenario. Check the documented response schema and input limits.",
    "تعذّر حفظ السيناريو. تحقق من مخطط الاستجابة وحدود المدخلات."
  ],
  "invalidScenario": [
    "Enter a documented status and valid scenario values.",
    "أدخل حالة موثّقة وقيمًا صالحة للسيناريو."
  ],
  "saved": [
    "Scenario saved.",
    "حُفظ السيناريو."
  ],
  "auth": [
    "Contract authentication",
    "مصادقة العقد"
  ],
  "anonymous": [
    "This operation allows anonymous requests.",
    "تسمح هذه العملية بالطلبات دون مصادقة."
  ],
  "authRequired": [
    "This operation requires documented authentication.",
    "تتطلب هذه العملية المصادقة الموثّقة."
  ],
  "createCredential": [
    "Generate or rotate test credential",
    "إنشاء بيانات اعتماد اختبار أو تدويرها"
  ],
  "rotateWarning": [
    "Generating a credential replaces the previous test credential for this scheme.",
    "يؤدي الإنشاء إلى استبدال بيانات اعتماد الاختبار السابقة لهذا المخطط."
  ],
  "generate": [
    "Generate credential",
    "إنشاء بيانات الاعتماد"
  ],
  "secretOnce": [
    "Copy this test credential now. It is shown once.",
    "انسخ بيانات اعتماد الاختبار الآن. تظهر مرة واحدة فقط."
  ],
  "hide": [
    "Hide",
    "إخفاء"
  ],
  "credentialError": [
    "Could not generate the test credential.",
    "تعذّر إنشاء بيانات اعتماد الاختبار."
  ],

  "usage": [
    "Plan usage",
    "استخدام الباقة"
  ],
  "working": [
    "Working…",
    "جارٍ التنفيذ…"
  ],
  "planDisabled": [
    "Mock Server is not enabled for this plan.",
    "خادم المحاكاة غير مفعّل في هذه الباقة."
  ],
  "reserved": [
    "Used today",
    "المستخدم اليوم"
  ],
  "remaining": [
    "Remaining",
    "المتبقي"
  ],
  "dailyLimit": [
    "Daily allowance",
    "الحد اليومي"
  ],
  "resetsAt": [
    "Next reset",
    "التجديد التالي"
  ],
  "quotaMissing": [
    "No daily mock allowance is configured.",
    "لم يُضبط حد طلبات المحاكاة اليومي."
  ],
  "usageError": [
    "Could not load mock plan usage.",
    "تعذّر تحميل استخدام باقة المحاكاة."
  ],
  "environmentSections": [
    "Environment sections",
    "أقسام البيئة"
  ],
  "revisions": [
    "Contract revisions",
    "إصدارات العقد"
  ],
  "revisionsHelp": [
    "Revisions are immutable. Upload a new JSON contract or choose an earlier revision.",
    "الإصدارات لا تُعدّل. ارفع عقد JSON جديدًا أو اختر إصدارًا سابقًا."
  ],
  "refresh": [
    "Refresh",
    "تحديث"
  ],
  "selectedRevision": [
    "Selected revision",
    "الإصدار المحدّد"
  ],
  "chooseRevision": [
    "Choose this revision",
    "اختيار هذا الإصدار"
  ],
  "confirmRevision": [
    "Confirm revision switch",
    "تأكيد تغيير الإصدار"
  ],
  "revisionWarning": [
    "Switching the contract disables this mock and clears response scenarios and test credentials. The environment ID and URL stay the same after reactivation.",
    "يؤدي تغيير العقد إلى تعطيل المحاكاة ومسح سيناريوهات الاستجابة وبيانات اعتماد الاختبار. يبقى معرّف البيئة ورابطها بعد إعادة التفعيل."
  ],
  "newRevision": [
    "New contract JSON",
    "عقد JSON جديد"
  ],
  "revisionFileHint": [
    "JSON only, up to 2 MiB. Uploading creates and selects a new immutable revision.",
    "JSON فقط، حتى 2 ميبيبايت. يؤدي الرفع إلى إنشاء إصدار جديد لا يُعدّل واختياره."
  ],
  "uploadRevision": [
    "Upload revision",
    "رفع الإصدار"
  ],
  "noRevisions": [
    "No revisions to display.",
    "لا توجد إصدارات للعرض."
  ],
  "revisionsError": [
    "Could not load contract revisions.",
    "تعذّر تحميل إصدارات العقد."
  ],
  "revisionUploadError": [
    "Could not upload the revision. Check the JSON contract and plan limits.",
    "تعذّر رفع الإصدار. تحقق من عقد JSON وحدود الباقة."
  ],
  "revisionSelectError": [
    "Could not select the revision. Refresh and try again.",
    "تعذّر اختيار الإصدار. حدّث القائمة وحاول مجددًا."
  ],
  "revisionUploaded": [
    "Revision saved.",
    "حُفظ الإصدار."
  ],
  "revisionSelected": [
    "Revision selected. The environment is disabled until reactivated.",
    "حُدّد الإصدار. البيئة معطّلة حتى تعيد تفعيلها."
  ],
  "logs": [
    "Recent request logs",
    "سجل الطلبات الأخير"
  ],
  "logsHelp": [
    "Only route templates, status, duration, and validation counts are shown. No request bodies or credentials are stored here.",
    "يُعرض قالب المسار والحالة والمدة وعدد أخطاء التحقق فقط، دون أجسام الطلبات أو بيانات الاعتماد."
  ],
  "logsError": [
    "Could not load mock request logs.",
    "تعذّر تحميل سجل طلبات المحاكاة."
  ],
  "noLogs": [
    "No requests have been recorded.",
    "لم تُسجّل أي طلبات."
  ],
  "validationIssues": [
    "Validation issues",
    "أخطاء التحقق"
  ],
  "chooseScenario": [
    "Saved scenarios",
    "السيناريوهات المحفوظة"
  ],
  "contractFallback": [
    "Contract fallback",
    "الاستجابة الافتراضية للعقد"
  ],
  "activeScenario": [
    "Active",
    "نشط"
  ],
  "newScenario": [
    "New scenario",
    "سيناريو جديد"
  ],
  "activateScenario": [
    "Activate scenario",
    "تفعيل السيناريو"
  ],
  "deleteScenario": [
    "Delete scenario",
    "حذف السيناريو"
  ],
  "deleteScenarioWarning": [
    "Delete this scenario? If it is active, the contract fallback will serve responses.",
    "هل تريد حذف هذا السيناريو؟ إذا كان نشطًا، ستُستخدم الاستجابة الافتراضية للعقد."
  ],
  "scenarioName": [
    "Scenario name",
    "اسم السيناريو"
  ],
  "activateOnSave": [
    "Activate after saving",
    "التفعيل بعد الحفظ"
  ],
  "scenarioActionError": [
    "Could not change the scenario. Refresh and try again.",
    "تعذّر تغيير السيناريو. حدّث وحاول مجددًا."
  ],
  "scenarioActivated": [
    "Scenario activated.",
    "فُعّل السيناريو."
  ],
  "scenarioDeleted": [
    "Scenario deleted.",
    "حُذف السيناريو."
  ],
  "confirmRevisionUpload": [
    "I understand the mock will be disabled and its scenarios and test credentials cleared.",
    "أفهم أنه سيتم تعطيل المحاكاة ومسح السيناريوهات وبيانات اعتماد الاختبار."
  ]
} as const;
