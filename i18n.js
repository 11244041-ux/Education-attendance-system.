'use strict';
// Interface language: English (default), Portuguese (Mozambique) or
// Traditional Chinese, matching the TCMS Portal's EN / PT / 中文 switch.
// The application writes English text; this layer translates what is shown
// (text, placeholders, labels, titles) and keeps the English original, so data
// values, form values and saved records never change with the language.
// Order: ?lang= from the Portal launch URL, then the saved choice, then English.
(function () {
  const LANGS = { en: 'en', pt: 'pt-MZ', zh: 'zh-Hant' };
  const KEY = 'tcms-education-lang';
  // [English, Português, 中文]
  const rows = [
    ['Tzu Chi Mozambique System · Module 02', 'Sistema Tzu Chi Moçambique · Módulo 02', '慈濟莫三比克系統 · 模組 02'],
    ['Education and Vocational Training', 'Educação e Formação Profissional', '教育與職業訓練'],
    ['Student profiles, class sessions, and student and staff attendance.', 'Perfis de estudantes, sessões de turma e presenças de estudantes e da equipa.', '學生資料、課堂與學生及職員出勤。'],
    ['Sign in to the TCMS Main Portal, then open Education from your modules.', 'Entre no Portal Principal TCMS e abra Educação a partir dos seus módulos.', '請先登入 TCMS 主入口網站，再從您的模組開啟「教育」。'],
    ['Skip to workspace content', 'Saltar para o conteúdo', '跳至工作區內容'],
    ['Refresh records', 'Atualizar registos', '重新整理紀錄'],
    ['Working…', 'A processar…', '處理中…'],
    ['Sign out', 'Sair', '登出'],
    ['Account', 'Conta', '帳戶'],
    ['Appearance', 'Aparência', '外觀'],
    ['Language', 'Idioma', '語言'],
    ['Light appearance', 'Aparência clara', '淺色外觀'],
    ['Dark appearance', 'Aparência escura', '深色外觀'],
    ['System appearance', 'Aparência do sistema', '跟隨系統'],
    ['Education sections', 'Secções de Educação', '教育功能區'],
    ['Education records', 'Registos de Educação', '教育紀錄'],
    ['Overview', 'Visão geral', '總覽'],
    ['Your Education workspace', 'O seu espaço de Educação', '您的教育工作區'],
    ['Authorized data', 'Dados autorizados', '授權資料'],
    ['Dashboard', 'Painel', '儀表板'],
    ['Students', 'Estudantes', '學生'],
    ['Academic management', 'Gestão académica', '學務管理'],
    ['Classes & locations', 'Turmas e locais', '班級與地點'],
    ['Enrollment', 'Matrículas', '註冊'],
    ['Sessions', 'Sessões', '課堂'],
    ['Teaching', 'Ensino', '教學'],
    ['Student attendance', 'Presenças dos estudantes', '學生出勤'],
    ['Assessments', 'Avaliações', '評量'],
    ['Staff attendance', 'Presenças da equipa', '職員出勤'],
    ['Records', 'Registos', '紀錄'],
    ['Administration', 'Administração', '系統管理'],
    ['My attendance', 'A minha presença', '我的出勤'],
    ['Add student', 'Adicionar estudante', '新增學生'],
    ['Create class', 'Criar turma', '建立班級'],
    ['Enroll a student', 'Matricular estudante', '為學生註冊'],
    ['Create session', 'Criar sessão', '建立課堂'],
    ['Create assessment', 'Criar avaliação', '建立評量'],
    ['Record staff attendance', 'Registar presença da equipa', '登錄職員出勤'],
    ['Grant or revoke a role', 'Atribuir ou retirar função', '授予或撤銷角色'],
    ['Add or edit a student', 'Adicionar ou editar estudante', '新增或編輯學生'],
    ['Create a class', 'Criar uma turma', '建立班級'],
    ['Archive or restore a class', 'Arquivar ou restaurar turma', '封存或還原班級'],
    ['Assign a teacher location', 'Atribuir local ao professor', '指派教師地點'],
    ['Add or edit an enrollment', 'Adicionar ou editar matrícula', '新增或編輯註冊'],
    ['Create a session', 'Criar uma sessão', '建立課堂'],
    ['Link a preserved session', 'Associar sessão preservada', '連結保留的課堂'],
    ['Create an assessment', 'Criar uma avaliação', '建立評量'],
    ['Record or correct a mark', 'Registar ou corrigir nota', '登錄或更正成績'],
    ['Record or correct staff attendance', 'Registar ou corrigir presença da equipa', '登錄或更正職員出勤'],
    ['Manage access and roles', 'Gerir acessos e funções', '管理存取與角色'],
    ['Programs, locations and classes', 'Programas, locais e turmas', '課程方案、地點與班級'],
    ['Teacher', 'Professor', '教師'],
    ['Single assigned location', 'Local atribuído (único)', '指派地點（單一）'],
    ['Save teacher location', 'Guardar local do professor', '儲存教師地點'],
    ['Teacher locations', 'Locais dos professores', '教師地點'],
    ['Location', 'Local', '地點'],
    ['Class name', 'Nome da turma', '班級名稱'],
    ['Program', 'Programa', '課程方案'],
    ['Vocational course', 'Curso profissional', '職業課程'],
    ['Grade level (1–8)', 'Classe (1–8)', '年級（1–8）'],
    ['Shift', 'Turno', '時段'],
    ['Morning', 'Manhã', '上午'],
    ['Afternoon', 'Tarde', '下午'],
    ['Academic year', 'Ano letivo', '學年'],
    ['Assigned teacher', 'Professor atribuído', '指派教師'],
    ['Class', 'Turma', '班級'],
    ['Action', 'Ação', '操作'],
    ['Archive', 'Arquivar', '封存'],
    ['Restore', 'Restaurar', '還原'],
    ['End active enrollments before archiving. Existing records are retained.', 'Termine as matrículas ativas antes de arquivar. Os registos existentes são mantidos.', '封存前請先結束有效註冊。既有紀錄會保留。'],
    ['Save class status', 'Guardar estado da turma', '儲存班級狀態'],
    ['Visible classes', 'Turmas visíveis', '可檢視的班級'],
    ['Program / course or grade', 'Programa / curso ou classe', '課程方案／課程或年級'],
    ['Year', 'Ano', '年度'],
    ['Status', 'Estado', '狀態'],
    ['Education access and roles', 'Acesso e funções de Educação', '教育存取與角色'],
    ["Approve an existing Portal account for this module. Other modules' permissions are unchanged.", 'Aprove uma conta existente do Portal para este módulo. As permissões dos outros módulos não mudam.', '核准現有的入口網站帳戶使用本模組。其他模組的權限不受影響。'],
    ['Module Auth User ID', 'ID de utilizador do módulo', '模組使用者 ID'],
    ['Use the verified account ID from the Education project. Portal identity mapping is managed separately.', 'Use o ID de conta verificado do projeto de Educação. A associação de identidades do Portal é gerida à parte.', '請使用教育專案中已驗證的帳戶 ID。入口網站身分對應另行管理。'],
    ['Existing Education account UUID', 'UUID de conta de Educação existente', '現有教育帳戶 UUID'],
    ['Education role', 'Função de Educação', '教育角色'],
    ['Grant role', 'Atribuir função', '授予角色'],
    ['Revoke role', 'Retirar função', '撤銷角色'],
    ['Save role change', 'Guardar alteração de função', '儲存角色變更'],
    ['Approved Education roles', 'Funções de Educação aprovadas', '已核准的教育角色'],
    ['Access requests from the Portal', 'Pedidos de acesso do Portal', '來自入口網站的存取申請'],
    ['People in Education', 'Pessoas na Educação', '教育模組人員'],
    ['People in education', 'Pessoas na Educação', '教育模組人員'],
    ['Everyone the Portal has linked to Education. Press Select to give that person a role with the form above.', 'Todas as pessoas que o Portal associou à Educação. Prima Selecionar para dar uma função a essa pessoa com o formulário acima.', '入口網站已連結至教育模組的所有人員。按「選擇」即可用上方表單為該人員指派角色。'],
    ['Education roles', 'Funções de Educação', '教育角色'],
    ['Education identity ID', 'ID de identidade na Educação', '教育身分 ID'],
    ['Press Select on a person in "People in Education" below to fill this in.', 'Prima Selecionar numa pessoa em "Pessoas na Educação", abaixo, para preencher.', '請在下方「教育模組人員」中按某人的「選擇」以填入。'],
    ['Select', 'Selecionar', '選擇'],
    ['No role', 'Sem função', '無角色'],
    ['No one yet.', 'Ainda ninguém.', '目前沒有人員。'],
    ['Name not sent by the Portal', 'Nome não enviado pelo Portal', '入口網站未提供姓名'],
    ['Access requests from the portal', 'Pedidos de acesso do Portal', '來自入口網站的存取申請'],
    ['Requested (UTC)', 'Pedido em (UTC)', '申請時間（UTC）'],
    ['Review an access request', 'Analisar um pedido de acesso', '審核存取申請'],
    ['Choose Review on a pending request.', 'Escolha Analisar num pedido pendente.', '請在待處理的申請上選擇「審核」。'],
    ['Decision', 'Decisão', '決定'],
    ['Approve', 'Aprovar', '核准'],
    ['Reject', 'Rejeitar', '拒絕'],
    ['Review', 'Analisar', '審核'],
    ['Pending', 'Pendente', '待處理'],
    ['Approved', 'Aprovado', '已核准'],
    ['Rejected', 'Rejeitado', '已拒絕'],
    ['Note (optional)', 'Nota (opcional)', '備註（選填）'],
    ['Save decision', 'Guardar decisão', '儲存決定'],
    ['No requests yet.', 'Ainda não há pedidos.', '目前沒有申請。'],
    ['After approving a teacher, assign their location in Classes & locations, then give them a class.', 'Depois de aprovar um professor, atribua a localização em Turmas e localizações e depois uma turma.', '核准教師後，請在「班級與地點」指派其地點，再分配班級。'],
    ["People added to Education in the TCMS Portal arrive here as requests. A pending request gives no access until an administrator approves it with a role. Other modules' permissions are unchanged.", 'As pessoas adicionadas à Educação no Portal TCMS chegam aqui como pedidos. Um pedido pendente não dá acesso até um administrador o aprovar com uma função. As permissões de outros módulos não mudam.', '在 TCMS 入口網站加入「教育」的人員會以申請形式出現在此。待處理的申請在管理員以角色核准前不具任何權限。其他模組的權限不變。'],
    ['Your access request has been received. An Education administrator must approve it before you can continue.', 'O seu pedido de acesso foi recebido. Um administrador de Educação tem de o aprovar antes de continuar.', '已收到您的存取申請。須經教育管理員核准後才能繼續。'],
    ['Your Education access request was not approved. Contact your Education administrator.', 'O seu pedido de acesso à Educação não foi aprovado. Contacte o seu administrador de Educação.', '您的教育存取申請未獲核准。請聯絡教育管理員。'],
    ['Name', 'Nome', '姓名'],
    ['Auth User ID', 'ID de utilizador', '使用者 ID'],
    ['Role', 'Função', '角色'],
    ['Role change history', 'Histórico de funções', '角色變更紀錄'],
    ['Time (UTC)', 'Hora (UTC)', '時間（UTC）'],
    ['Target Auth User ID', 'ID de utilizador visado', '目標使用者 ID'],
    ['Authorized by / source', 'Autorizado por / origem', '授權者／來源'],
    ['Student profiles', 'Perfis de estudantes', '學生資料'],
    ['Student number', 'Número de estudante', '學號'],
    ['Student name', 'Nome do estudante', '學生姓名'],
    ['Profile status', 'Estado do perfil', '資料狀態'],
    ['Active', 'Ativo', '有效'],
    ['Inactive', 'Inativo', '停用'],
    ['Archived', 'Arquivada', '已封存'],
    ['ACTIVE', 'ATIVA', '有效'],
    ['COMPLETED', 'CONCLUÍDA', '已完成'],
    ['WITHDRAWN', 'DESISTÊNCIA', '已退出'],
    ['Completed', 'Concluída', '已完成'],
    ['Withdrawn', 'Desistência', '已退出'],
    ['Save student', 'Guardar estudante', '儲存學生'],
    ['Save changes', 'Guardar alterações', '儲存變更'],
    ['Clear / cancel edit', 'Limpar / cancelar edição', '清除／取消編輯'],
    ['Clear / cancel correction', 'Limpar / cancelar correção', '清除／取消更正'],
    ['Student enrollment', 'Matrículas de estudantes', '學生註冊'],
    ['Student', 'Estudante', '學生'],
    ['Enrollment date', 'Data de matrícula', '註冊日期'],
    ['Last enrolled date (inclusive)', 'Último dia de matrícula (inclusive)', '最後註冊日（含）'],
    ['Save enrollment', 'Guardar matrícula', '儲存註冊'],
    ['Visible enrollments', 'Matrículas visíveis', '可檢視的註冊'],
    ['From', 'De', '起'],
    ['Until', 'Até', '迄'],
    ['Class sessions', 'Sessões de turma', '課堂'],
    ['Review a preserved session', 'Rever uma sessão preservada', '檢視保留的課堂'],
    ['Link an older session only after reviewing its original teacher, location and enrollment dates. Existing IDs and attendance records are retained.', 'Associe uma sessão antiga só depois de rever o professor, o local e as datas de matrícula originais. Os IDs e as presenças existentes são mantidos.', '請先檢查原教師、地點與註冊日期後再連結舊課堂。既有 ID 與出勤紀錄會保留。'],
    ['Unclassified session', 'Sessão não classificada', '未分類課堂'],
    ['Class with the original teacher', 'Turma com o professor original', '原教師的班級'],
    ['Link reviewed session', 'Associar sessão revista', '連結已檢視的課堂'],
    ['Session name', 'Nome da sessão', '課堂名稱'],
    ['Date', 'Data', '日期'],
    ['Sessions inherit their class teacher and location. Older unclassified sessions remain preserved for administrator review.', 'As sessões herdam o professor e o local da turma. As sessões antigas não classificadas ficam preservadas para revisão do administrador.', '課堂沿用班級的教師與地點。未分類的舊課堂會保留供管理員檢視。'],
    ['Save session', 'Guardar sessão', '儲存課堂'],
    ['Visible class sessions', 'Sessões de turma visíveis', '可檢視的課堂'],
    ['Session', 'Sessão', '課堂'],
    ['Attendance', 'Presenças', '出勤'],
    ['Not taken', 'Por registar', '未點名'],
    ['Class attendance register', 'Livro de presenças da turma', '班級點名表'],
    ['Choose your session, review the enrolled students, then save their attendance. No status is assumed.', 'Escolha a sessão, reveja os estudantes matriculados e guarde as presenças. Nenhum estado é assumido.', '請選擇課堂、檢視已註冊學生，再儲存出勤。系統不會預設任何狀態。'],
    ['Your class session', 'A sua sessão de turma', '您的課堂'],
    ['Mark all present', 'Marcar todos presentes', '全部標為出席'],
    ['Save changed attendance', 'Guardar presenças alteradas', '儲存變更的出勤'],
    ['Discard unsaved choices', 'Descartar escolhas não guardadas', '捨棄未儲存的選擇'],
    ['Register totals', 'Totais do livro de presenças', '點名統計'],
    ['Enrolled students for this session', 'Estudantes matriculados nesta sessão', '本課堂已註冊學生'],
    ['Attendance status', 'Estado de presença', '出勤狀態'],
    ['Save result', 'Resultado', '儲存結果'],
    ["If saving is interrupted, review each student's result. Some records may already be saved. Refresh before retrying an unconfirmed save.", 'Se a gravação for interrompida, reveja o resultado de cada estudante. Alguns registos podem já estar guardados. Atualize antes de repetir uma gravação não confirmada.', '若儲存中斷，請檢查每位學生的結果。部分紀錄可能已儲存。重試未確認的儲存前請先重新整理。'],
    ['Single-record entry and corrections', 'Registo individual e correções', '單筆登錄與更正'],
    ['Record student attendance', 'Registar presença do estudante', '登錄學生出勤'],
    ['Present', 'Presente', '出席'],
    ['Absent', 'Ausente', '缺席'],
    ['Late', 'Atrasado', '遲到'],
    ['Not marked', 'Por marcar', '未標記'],
    ['Not recorded', 'Sem registo', '未登錄'],
    ['Unsaved choice', 'Escolha não guardada', '未儲存的選擇'],
    ['Save student attendance', 'Guardar presença do estudante', '儲存學生出勤'],
    ['Filter by class session', 'Filtrar por sessão', '依課堂篩選'],
    ['Visible student attendance', 'Presenças de estudantes visíveis', '可檢視的學生出勤'],
    ['Assessments and marks', 'Avaliações e notas', '評量與成績'],
    ['Assessment marks are 0–20. Cram grade levels 1–8 identify the class, not the mark scale.', 'As notas vão de 0 a 20. As classes 1–8 do reforço escolar identificam a turma, não a escala de notas.', '成績範圍為 0–20。補習班的 1–8 年級代表班級，而非評分等級。'],
    ['Your class', 'A sua turma', '您的班級'],
    ['Subject', 'Disciplina', '科目'],
    ['Assessment title', 'Título da avaliação', '評量名稱'],
    ['Assessment', 'Avaliação', '評量'],
    ['Enrolled student', 'Estudante matriculado', '已註冊學生'],
    ['Mark (0–20)', 'Nota (0–20)', '成績（0–20）'],
    ['Save mark', 'Guardar nota', '儲存成績'],
    ['Marks', 'Notas', '成績'],
    ['Mark / 20', 'Nota / 20', '成績／20'],
    ['Revision', 'Revisão', '修訂'],
    ['Mark change history', 'Histórico de notas', '成績變更紀錄'],
    ['Student / assessment', 'Estudante / avaliação', '學生／評量'],
    ['Previous', 'Anterior', '上一頁'],
    ['Next', 'Seguinte', '下一頁'],
    ['New', 'Novo', '新值'],
    ['Record Education staff attendance', 'Registar presença da equipa de Educação', '登錄教育職員出勤'],
    ['Staff member', 'Membro da equipa', '職員'],
    ['Attendance date', 'Data da presença', '出勤日期'],
    ['Save staff attendance', 'Guardar presença da equipa', '儲存職員出勤'],
    ['My staff attendance', 'A minha presença', '我的出勤'],
    ['Education staff attendance', 'Presenças da equipa de Educação', '教育職員出勤'],
    ['Visible staff attendance', 'Presenças da equipa visíveis', '可檢視的職員出勤'],
    ['Education department prototype · Use fictional data until your team completes deployment and access testing.', 'Protótipo do departamento de Educação · Use dados fictícios até a equipa concluir a implementação e os testes de acesso.', '教育部門原型 · 在團隊完成部署與權限測試前，請使用虛構資料。'],
    ['Administrator', 'Administrador', '管理員'],
    ['Education staff', 'Equipa de Educação', '教育職員'],
    ['Education access awaits administrator approval.', 'O acesso à Educação aguarda aprovação do administrador.', '教育存取權限正在等待管理員核准。'],
    ['Administrator access · All three locations', 'Acesso de administrador · As três localidades', '管理員權限 · 全部三個地點'],
    ['Not assigned — contact your administrator', 'Não atribuído — contacte o administrador', '尚未指派，請聯絡管理員'],
    ['Personal attendance access', 'Acesso às presenças pessoais', '個人出勤權限'],
    ['Manage Education records across all three locations. Start with location and class setup.', 'Gira os registos de Educação das três localidades. Comece pela configuração de locais e turmas.', '管理三個地點的教育紀錄。請先設定地點與班級。'],
    ['Your assigned classes, student attendance and assessment records are available below.', 'As suas turmas, presenças e avaliações estão disponíveis abaixo.', '您負責的班級、學生出勤與評量紀錄如下。'],
    ['Your administrator records staff attendance. You can review your own records here.', 'O administrador regista as presenças da equipa. Pode rever aqui os seus registos.', '職員出勤由管理員登錄，您可在此查看自己的紀錄。'],
    ['Students in your view', 'Estudantes visíveis', '可檢視的學生'],
    ['Active classes', 'Turmas ativas', '有效班級'],
    ['Active enrollments', 'Matrículas ativas', '有效註冊'],
    ['Sessions today', 'Sessões hoje', '今日課堂'],
    ['My attendance records', 'Os meus registos de presença', '我的出勤紀錄'],
    ['Assign locations', 'Atribuir locais', '指派地點'],
    ['Review students', 'Rever estudantes', '檢視學生'],
    ['Create classes, assign teachers and review the course catalog.', 'Crie turmas, atribua professores e reveja o catálogo de cursos.', '建立班級、指派教師並檢視課程目錄。'],
    ['Manage classes', 'Gerir turmas', '管理班級'],
    ['You have a session today. Review its class register before saving attendance.', 'Tem uma sessão hoje. Reveja o livro de presenças antes de guardar.', '您今天有課堂。儲存出勤前請先檢視點名表。'],
    ['Take attendance', 'Registar presenças', '點名'],
    ['Create or review a class session before taking attendance.', 'Crie ou reveja uma sessão antes de registar presenças.', '點名前請先建立或檢視課堂。'],
    ['Review sessions', 'Rever sessões', '檢視課堂'],
    ['Review the attendance recorded for you.', 'Reveja as presenças registadas para si.', '查看您的出勤紀錄。'],
    ['View my attendance', 'Ver a minha presença', '查看我的出勤'],
    ['Search records', 'Pesquisar registos', '搜尋紀錄'],
    ['No matching records. Clear the search or filters to see more.', 'Nenhum registo corresponde. Limpe a pesquisa ou os filtros para ver mais.', '沒有符合的紀錄。請清除搜尋或篩選條件。'],
    ['No records yet.', 'Ainda não há registos.', '尚無紀錄。'],
    ['No students were enrolled on this session date. Review enrollment first.', 'Não havia estudantes matriculados nesta data. Reveja primeiro as matrículas.', '此課堂日期沒有已註冊學生。請先檢查註冊。'],
    ['Choose a session to load its enrolled students.', 'Escolha uma sessão para carregar os estudantes matriculados.', '請選擇課堂以載入已註冊學生。'],
    ['Save or discard the unsaved choices before changing sessions.', 'Guarde ou descarte as escolhas antes de mudar de sessão.', '切換課堂前，請先儲存或捨棄未儲存的選擇。'],
    ['Refresh records to check the unconfirmed saves before discarding or retrying.', 'Atualize os registos para verificar as gravações não confirmadas antes de descartar ou repetir.', '捨棄或重試前，請重新整理以確認未確認的儲存。'],
    ['Choose a status for every changed student before saving.', 'Escolha um estado para cada estudante alterado antes de guardar.', '儲存前，請為每位變更的學生選擇狀態。'],
    ['Choose an attendance status before saving.', 'Escolha um estado de presença antes de guardar.', '儲存前請選擇出勤狀態。'],
    ['Unconfirmed — refresh before retrying', 'Não confirmado — atualize antes de repetir', '未確認，重試前請重新整理'],
    ['Confirmed on refresh', 'Confirmado ao atualizar', '重新整理後已確認'],
    ['Refreshed — review before saving', 'Atualizado — reveja antes de guardar', '已重新整理，儲存前請檢視'],
    ['Records refreshed. Review any pending choices before saving.', 'Registos atualizados. Reveja as escolhas pendentes antes de guardar.', '紀錄已重新整理。儲存前請檢視待處理的選擇。'],
    ['Loading records…', 'A carregar registos…', '正在載入紀錄…'],
    ['Saved records loaded.', 'Registos guardados carregados.', '已載入儲存的紀錄。'],
    ['Education access has not been approved. Ask your Education administrator for a role.', 'O acesso à Educação não foi aprovado. Peça uma função ao administrador de Educação.', '尚未核准教育存取權限。請向教育管理員申請角色。'],
    ['An administrator must link your Education staff record before you can continue.', 'Um administrador tem de associar o seu registo de equipa de Educação antes de continuar.', '繼續之前，管理員須先連結您的教育職員紀錄。'],
    ['Saving…', 'A guardar…', '儲存中…'],
    ['Saved.', 'Guardado.', '已儲存。'],
    ['Saved', 'Guardado', '已儲存'],
    ['Not saved', 'Não guardado', '未儲存'],
    ['Saved successfully. Refreshing records…', 'Guardado com sucesso. A atualizar registos…', '儲存成功，正在重新整理紀錄…'],
    ['Saved successfully. Records are up to date.', 'Guardado com sucesso. Os registos estão atualizados.', '儲存成功，紀錄已是最新。'],
    ['Saved successfully, but records could not be refreshed. Do not submit again; use Refresh records.', 'Guardado com sucesso, mas não foi possível atualizar os registos. Não submeta de novo; use Atualizar registos.', '已儲存，但無法重新整理紀錄。請勿重複送出，請使用「重新整理紀錄」。'],
    ['Enter a value, not only spaces.', 'Introduza um valor, não apenas espaços.', '請輸入內容，不可只有空白。'],
    ['Signed out of this module.', 'Saiu deste módulo.', '已登出本模組。'],
    ['Module data cleared. Complete sign-out in the Portal.', 'Dados do módulo apagados. Conclua a saída no Portal.', '已清除模組資料。請在入口網站完成登出。'],
    ['Manage your account and password through the TCMS Main Portal.', 'Gira a sua conta e palavra-passe no Portal Principal TCMS.', '請透過 TCMS 主入口網站管理帳戶與密碼。'],
    ['Edit', 'Editar', '編輯'],
    ['Correct', 'Corrigir', '更正'],
    ['Save correction', 'Guardar correção', '儲存更正'],
    ['Editing an existing record.', 'A editar um registo existente.', '正在編輯現有紀錄。'],
    ['Needs location review', 'Local por rever', '地點待確認'],
    ['Choose status', 'Escolher estado', '選擇狀態'],
    ['Choose your class session', 'Escolha a sua sessão', '選擇您的課堂'],
    ['Choose student', 'Escolher estudante', '選擇學生'],
    ['Choose staff member', 'Escolher membro da equipa', '選擇職員'],
    ['All visible sessions', 'Todas as sessões visíveis', '所有可檢視的課堂'],
    ['Choose role', 'Escolher função', '選擇角色'],
    ['Choose enrolled student', 'Escolher estudante matriculado', '選擇已註冊學生'],
    ['Choose reviewed class', 'Escolher turma revista', '選擇已檢視的班級'],
    ['Choose course', 'Escolher curso', '選擇課程'],
    ['Choose teacher at this location', 'Escolher professor deste local', '選擇此地點的教師'],
    ['Choose student at class location', 'Escolher estudante do local da turma', '選擇班級地點的學生'],
    ['Choose class subject', 'Escolher disciplina', '選擇科目'],
    ['Choose eligible student', 'Escolher estudante elegível', '選擇符合資格的學生'],
    ['Choose preserved session', 'Escolher sessão preservada', '選擇保留的課堂'],
    ['Choose student location', 'Escolher local do estudante', '選擇學生地點'],
    ['Choose teacher', 'Escolher professor', '選擇教師'],
    ['Choose location', 'Escolher local', '選擇地點'],
    ['Choose program', 'Escolher programa', '選擇課程方案'],
    ['Choose class', 'Escolher turma', '選擇班級'],
    ['Choose your class', 'Escolha a sua turma', '選擇您的班級'],
    ['Choose assessment', 'Escolher avaliação', '選擇評量'],
    ['Unclassified class', 'Turma não classificada', '未分類班級'],
    ['Manage Ndeja, Kura and Metuchira. Assign each teacher one location before creating classes.', 'Gira Ndeja, Kura e Metuchira. Atribua um local a cada professor antes de criar turmas.', '管理 Ndeja、Kura 與 Metuchira。建立班級前，請為每位教師指派一個地點。'],
    ['Ask an administrator to assign your location before creating teaching records.', 'Peça a um administrador que atribua o seu local antes de criar registos de ensino.', '建立教學紀錄前，請請管理員指派您的地點。'],
    ['Portal access requests', 'Pedidos de acesso do Portal', '入口網站存取申請'],
    ['Refresh Portal identities', 'Atualizar identidades do Portal', '重新整理入口網站身分'],
    ['Education identity ID', 'ID de identidade de Educação', '教育身分 ID'],
    ['No roles', 'Sem funções', '無角色'],
    ['Portal user', 'Utilizador do Portal', '入口網站使用者'],
    ['Revoke', 'Retirar', '撤銷'],
    ['Review the selected user and role, then save to revoke access.', 'Reveja o utilizador e a função selecionados e guarde para retirar o acesso.', '請檢查所選使用者與角色，再儲存以撤銷存取。'],
    ['Portal connection timed out. Reopen Education from the Portal.', 'A ligação ao Portal expirou. Volte a abrir Educação a partir do Portal.', '入口網站連線逾時。請從入口網站重新開啟「教育」。'],
    ['Education session cleared.', 'Sessão de Educação apagada.', '已清除教育工作階段。'],
    ['Your session expired. Reopen Education from the TCMS Main Portal.', 'A sua sessão expirou. Volte a abrir Educação a partir do Portal Principal TCMS.', '您的工作階段已過期。請從 TCMS 主入口網站重新開啟「教育」。'],
    ['Your session could not be refreshed. Reopen Education from the TCMS Main Portal.', 'Não foi possível renovar a sua sessão. Volte a abrir Educação a partir do Portal Principal TCMS.', '無法更新您的工作階段。請從 TCMS 主入口網站重新開啟「教育」。'],
    ['Your session was rejected. Reopen Education from the TCMS Main Portal.', 'A sua sessão foi recusada. Volte a abrir Educação a partir do Portal Principal TCMS.', '您的工作階段遭拒。請從 TCMS 主入口網站重新開啟「教育」。'],
    ['Education could not verify your session. Reopen Education from the TCMS Main Portal.', 'Não foi possível verificar a sua sessão. Volte a abrir Educação a partir do Portal Principal TCMS.', '無法驗證您的工作階段。請從 TCMS 主入口網站重新開啟「教育」。'],
    ['The service could not be reached. Check your connection.', 'Não foi possível contactar o serviço. Verifique a ligação.', '無法連線至服務。請檢查網路連線。'],
    ['A teacher or administrator role is required.', 'É necessária a função de professor ou administrador.', '需要教師或管理員角色。'],
    ['An Education administrator role is required.', 'É necessária a função de administrador de Educação.', '需要教育管理員角色。'],
    ['Your role cannot record this attendance.', 'A sua função não pode registar esta presença.', '您的角色無法登錄此出勤。'],
    ['No change: this role is already in the requested state.', 'Sem alteração: a função já está no estado pedido.', '無變更：此角色已是所要求的狀態。'],
    ['No record was saved. Refresh and check your permissions.', 'Nenhum registo foi guardado. Atualize e verifique as suas permissões.', '沒有儲存任何紀錄。請重新整理並檢查權限。'],
    ['Class attendance register, horizontally scrollable', 'Livro de presenças da turma, deslocável na horizontal', '班級點名表，可水平捲動'],
    ['0 records', '0 registos', '0 筆紀錄'],
    ['MORNING', 'MANHÃ', '上午'],
    ['AFTERNOON', 'TARDE', '下午'],
    ['Submodule', 'Submódulo', '子模組'],
    ['All submodules', 'Todos os submódulos', '所有子模組'],
    ['Choose a submodule', 'Escolha um submódulo', '選擇子模組'],
    ['Choose submodule', 'Escolher submódulo', '選擇子模組'],
    ['Choose a submodule to see its records', 'Escolha um submódulo para ver os registos', '選擇子模組以查看紀錄'],
    ['You have access to more than one part of Education. Choose where to work.', 'Tem acesso a mais do que uma área de Educação. Escolha onde quer trabalhar.', '您可使用教育模組的多個部分，請選擇要進入的部分。'],
    ['Vocational Training', 'Formação Profissional', '職業訓練'],
    ['School Education', 'Educação Escolar', '學校教育'],
    ['Activities', 'Atividades', '活動'],
    ['Literacy', 'Alfabetização', '識字班'],
    ['Cram School, Literacy and other school programs', 'Reforço escolar, alfabetização e outros programas escolares', '補習班、識字班與其他學校課程'],
    ['Vocational courses and their classes', 'Cursos profissionais e as suas turmas', '職訓課程與班級'],
    ['Visits, moral classes and other work outside the main programs', 'Visitas, aulas de moral e outro trabalho fora dos programas principais', '訪視、品德課與主要課程以外的工作'],
    ['Person in charge', 'Pessoa responsável', '負責人'],
    ['Students enrolled here', 'Estudantes matriculados aqui', '此處註冊學生'],
    ['Save or discard the unsaved attendance choices before changing submodule.', 'Guarde ou descarte as presenças não guardadas antes de mudar de submódulo.', '切換子模組前，請先儲存或捨棄未儲存的出勤選擇。'],
    ['Add a vocational course', 'Adicionar curso profissional', '新增職訓課程'],
    ['Course name', 'Nome do curso', '課程名稱'],
    ['Save course', 'Guardar curso', '儲存課程'],
    ['The course also gets a subject with the same name for its assessments.', 'O curso recebe também uma disciplina com o mesmo nome para as avaliações.', '系統會同時建立同名科目供評量使用。'],
    ['Activity log', 'Registo de atividades', '活動紀錄'],
    ['Year totals', 'Totais do ano', '年度總計'],
    ['Programs & people', 'Programas e pessoas', '方案與人員'],
    ['Record an activity', 'Registar atividade', '登錄活動'],
    ['Record or edit an activity', 'Registar ou editar atividade', '登錄或編輯活動'],
    ['Assign a person in charge', 'Atribuir pessoa responsável', '指派負責人'],
    ['Assign or remove a person in charge', 'Atribuir ou retirar pessoa responsável', '指派或移除負責人'],
    ['Add or edit an activity program', 'Adicionar ou editar programa de atividades', '新增或編輯活動方案'],
    ['Administrator access · All activity programs', 'Acesso de administrador · Todos os programas de atividades', '管理員權限 · 所有活動方案'],
    ['Activity programs assigned to you', 'Programas de atividades atribuídos a si', '指派給您的活動方案'],
    ['Record and review work outside the main programs.', 'Registe e reveja o trabalho fora dos programas principais.', '登錄並檢視主要課程以外的工作。'],
    ['Work outside the main programs, recorded by the person in charge. Do not write participants\' names or health details here.', 'Trabalho fora dos programas principais, registado pela pessoa responsável. Não escreva aqui nomes nem dados de saúde dos participantes.', '主要課程以外的工作，由負責人登錄。請勿在此填寫參加者姓名或健康資料。'],
    ['Activity type', 'Tipo de atividade', '活動類型'],
    ['Place', 'Lugar', '場所'],
    ['Hours', 'Horas', '時數'],
    ['People who took part', 'Pessoas que participaram', '參加人員'],
    ['Staff', 'Equipa', '職員'],
    ['Volunteers', 'Voluntários', '志工'],
    ['Teachers', 'Professores', '教師'],
    ['Parents and officials', 'Pais e autoridades', '家長與官員'],
    ['Community members', 'Membros da comunidade', '社區民眾'],
    ['Partner organization', 'Organização parceira', '合作單位'],
    ['How the partner was involved', 'Como o parceiro participou', '合作單位的參與方式'],
    ['A partner visit needs the partner and their involvement.', 'Uma visita a parceiro exige o parceiro e a sua participação.', '合作單位訪視須填寫合作單位及其參與方式。'],
    ['Notes (optional)', 'Notas (opcional)', '備註（選填）'],
    ['Record status', 'Estado do registo', '紀錄狀態'],
    ['Save activity', 'Guardar atividade', '儲存活動'],
    ['Recorded activities', 'Atividades registadas', '已登錄活動'],
    ['Beneficiaries', 'Beneficiários', '受益人次'],
    ['Beneficiaries are students, parents and officials, and community members. Someone who joins two activities is counted twice. Archived records are not counted.', 'Os beneficiários são estudantes, pais e autoridades, e membros da comunidade. Quem participa em duas atividades conta duas vezes. Os registos arquivados não contam.', '受益人次包含學生、家長與官員及社區民眾。參加兩次活動者計兩次。已封存的紀錄不計入。'],
    ['Totals by program', 'Totais por programa', '各方案總計'],
    ['All programs', 'Todos os programas', '所有方案'],
    ['Home visits', 'Visitas domiciliárias', '家訪'],
    ['Partner visits', 'Visitas a parceiros', '合作單位訪視'],
    ['Partner involvement', 'Participação dos parceiros', '合作單位參與'],
    ['Activity programs and people in charge', 'Programas de atividades e pessoas responsáveis', '活動方案與負責人'],
    ['First give someone the Person in charge role in Administration. Then assign their programs here. They do not need to be a teacher.', 'Primeiro atribua a função Pessoa responsável em Administração. Depois atribua aqui os programas. Não precisa de ser professor.', '請先在「系統管理」授予負責人角色，再於此指派方案。負責人不必是教師。'],
    ['Assign', 'Atribuir', '指派'],
    ['Remove', 'Retirar', '移除'],
    ['Save assignment', 'Guardar atribuição', '儲存指派'],
    ['Program name', 'Nome do programa', '方案名稱'],
    ['Save program', 'Guardar programa', '儲存方案'],
    ['People in charge', 'Pessoas responsáveis', '負責人'],
    ['Activity programs', 'Programas de atividades', '活動方案'],
    ['School visit', 'Visita escolar', '學校訪視'],
    ['Home visit', 'Visita domiciliária', '家訪'],
    ['Partner visit', 'Visita a parceiro', '合作單位訪視'],
    ['Government visit', 'Visita ao governo', '政府拜訪'],
    ['Moral class', 'Aula de moral', '品德課'],
    ['Holiday plan', 'Plano de férias', '假期計畫'],
    ['Clean-up', 'Limpeza', '清掃'],
    ['Student club', 'Clube de estudantes', '學生社團'],
    ['Aphorism sharing', 'Partilha de aforismos', '靜思語分享'],
    ['Training', 'Formação', '培訓'],
    ['Other', 'Outro', '其他'],
    ['Choose person', 'Escolher pessoa', '選擇人員'],
    ['Review the person and program, then save to remove.', 'Reveja a pessoa e o programa e guarde para retirar.', '請確認人員與方案後儲存以移除。'],
    ['No person in charge is assigned to a program yet.', 'Ainda não há pessoa responsável atribuída a um programa.', '尚未指派任何方案負責人。'],
    ['Assign people', 'Atribuir pessoas', '指派人員'],
    ['Ask an Activities administrator to assign you to a program.', 'Peça a um administrador de Atividades que lhe atribua um programa.', '請向活動管理員申請指派方案。'],
    ['Record each activity after it takes place, with its hours and participants.', 'Registe cada atividade depois de realizada, com horas e participantes.', '活動結束後請登錄，並填寫時數與參加人數。'],
    ['See this year’s sessions, hours, beneficiaries and volunteers.', 'Veja as sessões, horas, beneficiários e voluntários deste ano.', '查看今年的場次、時數、受益人次與志工人次。'],
    ['View year totals', 'Ver totais do ano', '查看年度總計'],
    ['Activities this year', 'Atividades este ano', '今年活動'],
    ['Hours this year', 'Horas este ano', '今年時數'],
    ['Beneficiaries this year', 'Beneficiários este ano', '今年受益人次'],
    ['Volunteers this year', 'Voluntários este ano', '今年志工人次'],
    ['No change: this assignment is already in the requested state.', 'Sem alteração: a atribuição já está no estado pedido.', '無變更：此指派已是所要求的狀態。']
  ];
  const dict = { pt: new Map(), zh: new Map() };
  for (const [en, pt, zh] of rows) { dict.pt.set(en, pt); dict.zh.set(en, zh); }
  const roles = { Administrator: 1, Teacher: 1, 'Education staff': 1 };
  const one = (lang, text) => dict[lang].get(text) ?? text;
  // Messages built from parts: [pattern, {pt, zh}] where each is a function of the match.
  const patterns = [
    [/^(\d+) enrolled student\(s\) · (\d+) unsaved choice\(s\)\.$/, { pt: m => m[1] + ' estudante(s) matriculado(s) · ' + m[2] + ' escolha(s) não guardada(s).', zh: m => '已註冊學生 ' + m[1] + ' 位 · 未儲存的選擇 ' + m[2] + ' 項。' }],
    [/^(Present|Absent|Late|Not marked): (\d+)$/, { pt: m => one('pt', m[1]) + ': ' + m[2], zh: m => one('zh', m[1]) + '：' + m[2] }],
    [/^Saved: (.+)$/, { pt: m => 'Guardado: ' + one('pt', m[1]), zh: m => '已儲存：' + one('zh', m[1]) }],
    [/^Taken · (.+)$/, { pt: m => 'Registadas · ' + m[1], zh: m => '已點名 · ' + m[1] }],
    [/^Partial · (.+)$/, { pt: m => 'Parcial · ' + m[1], zh: m => '部分 · ' + m[1] }],
    [/^Showing (\d+)–(\d+) of (\d+)$/, { pt: m => 'A mostrar ' + m[1] + '–' + m[2] + ' de ' + m[3], zh: m => '顯示第 ' + m[1] + '–' + m[2] + ' 筆，共 ' + m[3] + ' 筆' }],
    [/^Search (.+)$/, { pt: m => 'Pesquisar: ' + lower(one('pt', cap(m[1]))), zh: m => '搜尋' + one('zh', cap(m[1])) }],
    [/^All (.+) options$/, { pt: m => 'Todos: ' + lower(one('pt', cap(m[1]))), zh: m => '全部' + one('zh', cap(m[1])) }],
    [/^Previous page of (.+)$/, { pt: m => 'Página anterior: ' + lower(one('pt', cap(m[1]))), zh: m => one('zh', cap(m[1])) + '：上一頁' }],
    [/^Next page of (.+)$/, { pt: m => 'Página seguinte: ' + lower(one('pt', cap(m[1]))), zh: m => one('zh', cap(m[1])) + '：下一頁' }],
    [/^(.+) table, horizontally scrollable$/, { pt: m => 'Tabela ' + lower(one('pt', m[1])) + ', deslocável na horizontal', zh: m => one('zh', m[1]) + '表格，可水平捲動' }],
    [/^Attendance status for (.+)$/, { pt: m => 'Estado de presença de ' + m[1], zh: m => m[1] + ' 的出勤狀態' }],
    [/^Teaching location: (.+)$/, { pt: m => 'Local de ensino: ' + one('pt', m[1]), zh: m => '教學地點：' + one('zh', m[1]) }],
    [/^Your location: (.*)\. Attendance and assessments are limited to your assigned classes\.$/, { pt: m => 'O seu local: ' + m[1] + '. As presenças e avaliações limitam-se às suas turmas.', zh: m => '您的地點：' + m[1] + '。出勤與評量僅限您負責的班級。' }],
    [/^(\d+) student attendance record\(s\)\.$/, { pt: m => m[1] + ' registo(s) de presença de estudantes.', zh: m => '學生出勤紀錄 ' + m[1] + ' 筆。' }],
    [/^(\d+) staff attendance record\(s\)\.$/, { pt: m => m[1] + ' registo(s) de presença da equipa.', zh: m => '職員出勤紀錄 ' + m[1] + ' 筆。' }],
    [/^(\d+) teacher\(s\) need a location assignment\.$/, { pt: m => m[1] + ' professor(es) precisam de um local atribuído.', zh: m => '有 ' + m[1] + ' 位教師需要指派地點。' }],
    [/^(\d+) preserved student profile\(s\) need a location review\.$/, { pt: m => m[1] + ' perfil(is) de estudante preservado(s) precisam de revisão de local.', zh: m => '有 ' + m[1] + ' 筆保留的學生資料需要確認地點。' }],
    [/^Saving attendance for (\d+) changed student record\(s\)\. Keep this page open\.$/, { pt: m => 'A guardar ' + m[1] + ' presença(s) alterada(s). Mantenha esta página aberta.', zh: m => '正在儲存 ' + m[1] + ' 筆變更的出勤，請勿關閉此頁。' }],
    [/^Saved (\d+) of (\d+) changed record\(s\)\.(.*)$/, { pt: m => 'Guardados ' + m[1] + ' de ' + m[2] + ' registo(s) alterado(s).' + (m[3] ? ' As restantes escolhas não foram submetidas.' : ''), zh: m => '已儲存 ' + m[1] + '／' + m[2] + ' 筆變更。' + (m[3] ? '其餘選擇尚未送出。' : '') }],
    [/^Cram · Grade (\d+) · (.+)$/, { pt: m => 'Reforço escolar · ' + m[1] + 'ª classe · ' + one('pt', m[2]), zh: m => '補習班 · ' + m[1] + ' 年級 · ' + one('zh', m[2]) }],
    [/^(.+) · (Active|Archived)$/, { pt: m => m[1] + ' · ' + one('pt', m[2]), zh: m => m[1] + ' · ' + one('zh', m[2]) }],
    [/^(Administrator|Teacher|Person in charge) · (School Education|Vocational Training|Activities)$/, { pt: m => one('pt', m[1]) + ' · ' + one('pt', m[2]), zh: m => one('zh', m[1]) + ' · ' + one('zh', m[2]) }],
    [/^((?:Administrator|Teacher|Person in charge)(?:, (?:Administrator|Teacher|Person in charge))+)$/, { pt: m => m[1].split(', ').map(r => one('pt', r)).join(', '), zh: m => m[1].split(', ').map(r => one('zh', r)).join('、') }],
    // "Name · Administrator, Teacher": translate the role list only.
    [/^(.+) · ((?:Administrator|Teacher|Education staff|Person in charge)(?:, (?:Administrator|Teacher|Education staff|Person in charge))*)$/, { pt: m => m[1] + ' · ' + m[2].split(', ').map(r => one('pt', r)).join(', '), zh: m => m[1] + ' · ' + m[2].split(', ').map(r => one('zh', r)).join('、') }],
    [/^(\d+) in other submodules$/, { pt: m => m[1] + ' noutros submódulos', zh: m => '其他子模組 ' + m[1] + ' 項' }],
    // A list such as "Teacher · School Education, Education staff": translate each
    // item; only when every item is known, so ordinary sentences are left alone.
    [/^.+, .+$/, { pt: m => list('pt', m[0], ', '), zh: m => list('zh', m[0], '、') }]
  ];
  function list(lang, text, joiner) {
    const parts = text.split(', '), out = parts.map(part => translate(lang, part));
    return out.every((value, i) => value !== parts[i]) ? out.join(joiner) : undefined;
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const lower = s => s.charAt(0).toLowerCase() + s.slice(1);
  function translate(lang, text) {
    if (lang === 'en' || !text) return text;
    const lead = text.match(/^\s*/)[0], trail = text.match(/\s*$/)[0], core = text.trim();
    if (!core) return text;
    let out = dict[lang].get(core);
    if (out === undefined) for (const [re, fns] of patterns) { const m = core.match(re); if (m) { out = fns[lang](m); if (out !== undefined) break; } }
    return out === undefined ? text : lead + out + trail;
  }

  const fromUrl = new URLSearchParams(window.location.search).get('lang')?.slice(0, 2).toLowerCase();
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch (_) {}
  let lang = fromUrl in LANGS ? fromUrl : saved in LANGS ? saved : 'en';

  // English originals of translated text nodes and attributes.
  const textSource = new WeakMap(), textShown = new WeakMap();
  const ATTRS = ['placeholder', 'aria-label', 'title', 'data-label'];
  const attrSource = new WeakMap();
  function sourceOf(node) {
    const shown = textShown.get(node);
    if (shown === undefined || shown !== node.nodeValue) textSource.set(node, node.nodeValue);
    return textSource.get(node);
  }
  function translateText(node) {
    const parent = node.parentNode;
    if (!parent || parent.nodeName === 'SCRIPT' || parent.nodeName === 'STYLE' || parent.closest?.('[data-i18n-skip]')) return;
    const source = sourceOf(node), next = translate(lang, source);
    textShown.set(node, next);
    if (node.nodeValue !== next) node.nodeValue = next;
  }
  function translateAttrs(element) {
    if (element.closest?.('[data-i18n-skip]')) return;
    let map = attrSource.get(element);
    for (const name of ATTRS) {
      if (!element.hasAttribute(name)) continue;
      const value = element.getAttribute(name);
      if (!map) { map = {}; attrSource.set(element, map); }
      const record = map[name];
      if (!record || record.shown !== value) map[name] = { source: value, shown: value };
      const next = translate(lang, map[name].source);
      map[name].shown = next;
      if (value !== next) element.setAttribute(name, next);
    }
  }
  function translateTree(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) { translateText(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE) return;
    translateAttrs(root);
    for (const element of root.querySelectorAll('*')) translateAttrs(element);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) translateText(node);
  }
  // English text of an element, whatever language is shown (used by filters).
  function original(element) {
    if (!element) return '';
    let out = '';
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) out += textShown.has(node) ? sourceOf(node) : node.nodeValue;
    return out;
  }
  function syncControls() {
    document.documentElement.lang = LANGS[lang];
    for (const button of document.querySelectorAll('[data-lang-option]')) button.setAttribute('aria-pressed', String(button.dataset.langOption === lang));
  }
  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') translateText(record.target);
      else if (record.type === 'attributes') translateAttrs(record.target);
      else for (const node of record.addedNodes) translateTree(node);
    }
  });
  function start() {
    syncControls();
    translateTree(document.body);
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  function setLanguage(next) {
    if (!(next in LANGS)) return;
    lang = next;
    try { localStorage.setItem(KEY, next); } catch (_) {}
    syncControls();
    translateTree(document.body);
    document.dispatchEvent(new CustomEvent('tcms-language-change', { detail: { lang } }));
  }
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-lang-option]');
    if (button) setLanguage(button.dataset.langOption);
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  window.tcmsI18n = { setLanguage, original, translate: text => translate(lang, text), get lang() { return lang; } };
}());
