package in.renovationledger;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WorkdayRepository extends JpaRepository<Workday, Long> {
  List<Workday> findByDateBetweenOrderByDateAsc(LocalDate from, LocalDate to);
  Optional<Workday> findByDate(LocalDate date);
}
