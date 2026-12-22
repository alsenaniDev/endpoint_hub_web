export const copy = {
  "customContractError": ["This JSON could not be saved against the selected contract. Check its shape, media type and supported schema limits; the active response was not changed.", "تعذر حفظ JSON وفق العقد المحدد. تحقق من الشكل ونوع المحتوى وحدود العقد؛ لم تتغير الاستجابة المفعّلة."],

  "independentScenarioTitle": ["Scenario request and response", "طلب واستجابة السيناريو"],
  "independentScenarioHint": ["This scenario has its own request validation and response. The endpoint method, path and authentication stay unchanged.", "لهذا السيناريو طلب واستجابة وتحقيق مستقل. يبقى الميثود والمسار والمصادقة ثابتة."],
  "independentScenarioEdit": ["Define or edit this scenario contract", "تعريف أو تعديل عقد هذا السيناريو"],
  "independentScenarioUseExisting": ["Use endpoint contract instead", "استخدام عقد نقطة النهاية"],
  "independentScenarioUnavailable": ["This imported response uses advanced contract features. Create a new independent scenario to define its fields visually without losing the original contract.", "تستخدم هذه الاستجابة خصائص عقد متقدمة. أنشئ سيناريو مستقلًا جديدًا لتعريف حقوله بصريًا دون تغيير العقد الأصلي."],
  "independentScenarioInvalid": ["Check the HTTP status, parameter names, field types, values and pagination settings.", "تحقق من رمز الحالة وأسماء المعاملات وأنواع الحقول وقيمها وإعدادات ترقيم الصفحات."],
  "independentScenarioStatus": ["Response status for this scenario", "رمز استجابة هذا السيناريو"],
  "independentCreationHelp": ["Each scenario has independent request parameters, body, response and pagination. The first is active by default.", "لكل سيناريو معاملات وجسم طلب واستجابة وترقيم صفحات مستقلة. السيناريو الأول نشط افتراضيًا."],
  "firstScenario": ["First scenario", "السيناريو الأول"],
  "addScenarioContract": ["Add scenario", "إضافة سيناريو"],
  "removeScenarioContract": ["Remove scenario", "إزالة السيناريو"],
  "paginationContractHint": ["Choose the fields already declared in the selected API contract. We suggest common names automatically.", "اختر من الحقول المعرّفة في عقد الـAPI. نقترح الأسماء الشائعة تلقائيًا."],
  "paginationLoadingOptions": ["Reading pagination fields from the selected contract…", "جارٍ قراءة حقول ترقيم الصفحات من العقد…"],
  "paginationOptionsFailed": ["Could not read the contract fields. Refresh or retry.", "تعذرت قراءة حقول العقد. أعد المحاولة أو حدّث الصفحة."],
  "paginationMissingParameters": ["This endpoint has fewer than two documented query parameters. Add page number and page size parameters to the contract, then upload a new revision, or create a mock with a Paginated list response.", "نقطة النهاية لا تحتوي على معاملي استعلام موثقين. أضف رقمي الصفحة والحجم إلى العقد وارفع إصدارًا جديدًا، أو أنشئ Mock باستجابة قائمة مرقمة."],
  "paginationMissingList": ["This response does not define an object containing an array. Select a paginated response or update the contract.", "هذه الاستجابة لا تعرّف كائنًا يحتوي قائمة. اختر استجابة مرقمة أو حدّث العقد."],
  "paginationComplexContract": ["The contract is too complex to list safe pagination mappings. Use a simpler documented response.", "العقد معقد جدًا لعرض حقول ترقيم الصفحات بأمان. استخدم استجابة موثقة أبسط."],
  "paginationChooseList": ["Choose a list field", "اختر حقل القائمة"],
  "paginationChooseParameter": ["Choose a documented query parameter", "اختر معامل استعلام موثقًا"],
  "paginationChooseMetadata": ["Choose a unique documented integer field or leave it empty.", "اختر حقلًا رقميًا صحيحًا موثقًا غير مكرر أو اتركه فارغًا."],
  "paginationTurnOff": ["Turn off pagination", "إلغاء ترقيم الصفحات"],
  "paginationOptionalHint": ["Optional: map the documented fields that should reflect the page information.", "اختياري: اختر الحقول الموثقة التي تعكس معلومات الصفحة."],
  "paginationNone": ["Not mapped", "غير مرتبط"],
  "paginationResponseHint": ["For a response like {\"items\": [...]}, enter items. For a nested list, enter /data/items.", "إذا كانت الاستجابة مثل {\"items\": [...] }، اكتب items. وللقائمة المتداخلة اكتب /data/items."],
  "paginationPageHint": ["Example: ?pageNumber=1 — enter pageNumber, not 1.", "مثال: ?pageNumber=1 — اكتب pageNumber وليس 1."],
  "paginationSizeHint": ["Example: ?pageSize=10 — enter pageSize, not 10.", "مثال: ?pageSize=10 — اكتب pageSize وليس 10."],
  "paginationRecordsHint": ["How many fake records exist in total, across all pages.", "إجمالي البيانات الوهمية في جميع الصفحات."],
  "paginationDefaultsHint": ["Used when the caller does not include a page or size.", "تُستخدم في حال لم يرسل المستدعي رقم الصفحة أو حجمها."],
  "paginationMetadata": ["Optional response metadata", "حقول معلومات الصفحات الاختيارية"],
  "paginationMetadataHint": ["Fill only the fields your response actually contains, using their names. Leave the rest empty.", "أدخل أسماء الحقول الموجودة فعلًا في الاستجابة فقط، واترك الباقي فارغًا."],
  "paginationSchemaHint": ["Usually leave this empty: the contract supplies the item schema.", "اتركه فارغًا عادةً؛ مخطط العنصر موجود في العقد."],
  "paginationContractQueryError": ["The page and size parameter names must both exist in your API contract. Enter names like pageNumber and pageSize, not 1 and 10.", "يجب أن يكون اسما باراميتر الصفحة والحجم موجودين في العقد. اكتب مثلًا pageNumber وpageSize، وليس 1 و10."],
  "paginationContractArrayError": ["The list field does not match an array in the response contract. Check the field name and nesting.", "حقل القائمة لا يطابق مصفوفة في عقد الاستجابة. تحقق من اسمه وموقعه."],
  "paginationContractObjectError": ["Pagination requires a response object containing a list. Select a response that defines this structure.", "يتطلب ترقيم الصفحات استجابة من نوع كائن يحتوي قائمة. اختر استجابة تحتوي هذا الشكل."],
  "scenarioFixFields": ["Fix the following fields to save the scenario:", "صحّح الحقول التالية لحفظ السيناريو:"],
  "scenarioStatusError": ["Select a status documented in the contract.", "اختر رمز حالة معرّفًا في العقد."],
  "scenarioDelayError": ["Enter a whole number from 0 to 60000.", "أدخل عددًا صحيحًا من 0 إلى 60000."],
  "scenarioNameError": ["Enter a name of 1 to 80 characters.", "أدخل اسمًا من 1 إلى 80 حرفًا."],
  "scenarioNameConflict": ["Use a unique name; at most 10 scenarios are allowed.", "استخدم اسمًا غير مكرر؛ الحد الأقصى 10 سيناريوهات."],
  "scenarioJsonError": ["Enter valid JSON.", "أدخل JSON صالحًا."],
  "scenarioCountError": ["Enter a whole number from 0 to 100.", "أدخل عددًا صحيحًا من 0 إلى 100."],
  "scenarioPointerError": ["Enter a field name such as items or a nested path such as /data/items.", "أدخل اسم حقل مثل items أو مسارًا مثل /data/items."],
  "scenarioSchemaPointerError": ["Use a schema pointer starting with #/ or leave blank.", "أدخل مؤشر مخطط يبدأ بـ #/ أو اتركه فارغًا."],
  "scenarioQueryError": ["Enter the documented query parameter name, not its value.", "أدخل اسم معامل الاستعلام في العقد، وليس قيمته."],
  "scenarioDistinctQueryError": ["Page and size must use different query parameter names.", "يجب أن يكون اسما معاملي الصفحة والحجم مختلفين."],
  "scenarioRecordsError": ["Enter a whole number from 0 to 10000.", "أدخل عددًا صحيحًا من 0 إلى 10000."],
  "scenarioPageError": ["Enter a whole number of at least 1.", "أدخل عددًا صحيحًا لا يقل عن 1."],
  "scenarioSizeError": ["Enter a whole number from 1 to 100.", "أدخل عددًا صحيحًا من 1 إلى 100."],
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
  "paginationHint": ["Match the request parameters and response fields in your API contract. Fields marked * are required.", "طابق أسماء باراميترات الطلب وحقول الاستجابة مع عقد الـAPI. الحقول المميزة بنجمة * إلزامية."],
  "items": ["List field in response", "حقل القائمة في الاستجابة"],
  "itemSchema": ["Custom item schema (optional, advanced)", "مخطط مخصص للعناصر (اختياري، متقدم)"],
  "pageParameter": ["Page parameter name", "اسم باراميتر رقم الصفحة"],
  "sizeParameter": ["Page size parameter name", "اسم باراميتر حجم الصفحة"],
  "totalRecords": ["Total mock records", "إجمالي السجلات الوهمية"],
  "defaultPage": ["Default page number", "رقم الصفحة الافتراضية"],
  "defaultPageSize": ["Default records per page", "عدد السجلات في الصفحة افتراضيًا"],
  "totalCount": ["Total count field (optional)", "حقل إجمالي السجلات (اختياري)"],
  "pageNumber": ["Page number field (optional)", "حقل رقم الصفحة (اختياري)"],
  "pageSize": ["Page size field (optional)", "حقل حجم الصفحة (اختياري)"],
  "totalPages": ["Total pages field (optional)", "حقل إجمالي الصفحات (اختياري)"],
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
