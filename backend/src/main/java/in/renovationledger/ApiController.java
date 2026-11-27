package in.renovationledger;

import org.springframework.web.bind.annotation.*;
import org.springframework.http.MediaType;
import org.springframework.web.multipart.MultipartFile;
import java.nio.file.Paths;
import java.time.LocalDate;
import java.util.*;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "${app.allowed-origins}")
public class ApiController {
  private final ExpenseRepository expenses;
  private final ContractorRepository contractors;
  private final WorkdayRepository workdays;
  private final ReceiptStorageService receiptStorage;
  private final ActivityNotificationRepository notifications;

  public ApiController(ExpenseRepository expenses, ContractorRepository contractors,
      WorkdayRepository workdays, ReceiptStorageService receiptStorage,
      ActivityNotificationRepository notifications) {
    this.expenses = expenses; this.contractors = contractors; this.workdays = workdays;
    this.receiptStorage = receiptStorage; this.notifications = notifications;
  }

  @GetMapping("/expenses") public List<Expense> expenses() { return expenses.findAll(); }
  @GetMapping("/workdays")
  public List<Workday> workdays(@RequestParam LocalDate from, @RequestParam LocalDate to) {
    if (from.isAfter(to)) throw new IllegalArgumentException("Start date must be on or before end date");
    return workdays.findByDateBetweenOrderByDateAsc(from, to);
  }
  @PutMapping("/workdays/{date}")
  public Workday setWorkday(@PathVariable LocalDate date, @RequestBody Map<String, Boolean> body) {
    Boolean workDone = body == null ? null : body.get("workDone");
    if (workDone == null) throw new IllegalArgumentException("workDone is required");
    Workday workday = workdays.findByDate(date).orElseGet(Workday::new);
    workday.date = date;
    workday.workDone = workDone;
    return workdays.save(workday);
  }
  @DeleteMapping("/workdays/{date}")
  public void clearWorkday(@PathVariable LocalDate date) {
    workdays.findByDate(date).ifPresent(workdays::delete);
  }

  @PostMapping("/expenses") public Expense addExpense(@RequestBody Expense e) {
    if (e.amount == null || e.amount <= 0) throw new IllegalArgumentException("Amount must be greater than zero");
    Expense expense = expenses.save(e);
    ActivityNotification notification = new ActivityNotification();
    notification.message = "New expense: " + expense.description + " — " + money(expense.amount);
    notifications.save(notification);
    return expense;
  }
  @DeleteMapping("/expenses/{id}") public void deleteExpense(@PathVariable Long id) { expenses.deleteById(id); }

  @PostMapping(value="/receipts", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
  public Map<String,String> upload(@RequestParam("file") MultipartFile file) throws Exception {
    String original = Paths.get(Objects.requireNonNull(file.getOriginalFilename())).getFileName().toString();
    String safe = UUID.randomUUID() + "-" + original.replaceAll("[^a-zA-Z0-9._-]", "_");
    receiptStorage.store(safe, file);
    return Map.of("filename", safe);
  }
  @GetMapping("/receipts/{name}")
  public org.springframework.http.ResponseEntity<byte[]> receipt(@PathVariable String name) throws Exception {
    ReceiptStorageService.StoredReceipt receipt = receiptStorage.load(name);
    if (receipt == null) return org.springframework.http.ResponseEntity.notFound().build();
    return org.springframework.http.ResponseEntity.ok()
        .header("Content-Type", receipt.contentType())
        .body(receipt.content());
  }

  @GetMapping("/contractors") public List<Contractor> contractors() { return contractors.findAll(); }
  @PostMapping("/contractors") public Contractor addContractor(@RequestBody Contractor c) {
    if (c.paidAmount == null) c.paidAmount = 0.0;
    if (c.agreedAmount == null) c.agreedAmount = 0.0;
    return contractors.save(c);
  }
  @PutMapping("/contractors/{id}") public Contractor updateContractor(@PathVariable Long id, @RequestBody Contractor c) {
    c.id = id; return contractors.save(c);
  }
  @DeleteMapping("/contractors/{id}") public void deleteContractor(@PathVariable Long id) { contractors.deleteById(id); }

  @PutMapping("/expenses/{id}/receipt")
  public Expense setReceiptReference(@PathVariable Long id, @RequestBody Map<String,String> body) {
    Expense expense = expenses.findById(id).orElseThrow();
    expense.receiptFile = body.get("receiptFile");
    return expenses.save(expense);
  }

  @PostMapping(value="/expenses/{id}/receipt", consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
  public Expense replaceReceipt(@PathVariable Long id, @RequestParam("file") MultipartFile file) throws Exception {
    Expense expense = expenses.findById(id).orElseThrow();
    String original = Paths.get(Objects.requireNonNull(file.getOriginalFilename())).getFileName().toString();
    String safe = UUID.randomUUID() + "-" + original.replaceAll("[^a-zA-Z0-9._-]", "_");
    receiptStorage.store(safe, file);
    expense.receiptFile = safe;
    return expenses.save(expense);
  }

  @PutMapping("/expenses/{id}") public Expense updateExpense(@PathVariable Long id, @RequestBody Expense updated) {
    Expense expense = expenses.findById(id).orElseThrow();
    expense.date = updated.date;
    expense.description = updated.description;
    expense.category = updated.category;
    expense.paymentMethod = updated.paymentMethod;
    expense.paidTo = updated.paidTo;
    expense.amount = updated.amount;
    return expenses.save(expense);
  }

  @GetMapping("/notifications") public List<ActivityNotification> notificationList() {
    return notifications.findAllByOrderByCreatedAtDesc();
  }

  @PutMapping("/notifications/read") public void markNotificationsRead() {
    for (ActivityNotification notification : notifications.findAll()) {
      notification.readByViewer = true;
      notifications.save(notification);
    }
  }

  private static String money(Double amount) {
    return "₹" + (amount == null ? "0" : String.format("%,.0f", amount));
  }
}
