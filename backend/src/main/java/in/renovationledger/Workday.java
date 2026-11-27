package in.renovationledger;

import jakarta.persistence.*;
import java.time.LocalDate;

@Entity
public class Workday {
  @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
  @Column(nullable = false, unique = true) public LocalDate date;
  @Column(nullable = false) public boolean workDone;
}
