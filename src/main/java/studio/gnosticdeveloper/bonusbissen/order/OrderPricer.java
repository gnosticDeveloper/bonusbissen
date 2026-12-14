package studio.gnosticdeveloper.bonusbissen.order;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;
import studio.gnosticdeveloper.bonusbissen.entity.MenuItem;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOption;
import studio.gnosticdeveloper.bonusbissen.entity.MenuOptionGroup;
import studio.gnosticdeveloper.bonusbissen.exception.BadRequestException;
import studio.gnosticdeveloper.bonusbissen.repository.MenuItemRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuOptionGroupRepository;
import studio.gnosticdeveloper.bonusbissen.repository.MenuOptionRepository;

/**
 * Turns the customer's ids into priced, named order lines straight from the storefront's menu.
 * Nothing the client says about price or names is read. An id that is unknown, from another
 * storefront, sold out, or that breaks a group's min/max is a 400 that asks the customer to
 * refresh the menu (the three cases are deliberately indistinguishable).
 */
@Component
public class OrderPricer {

    /** What fits the {@code total} column. */
    private static final BigDecimal MAX_TOTAL = new BigDecimal("9999999999.99");

    /** The lines, in request order, and their sum. */
    public record Priced(List<OrderLine> lines, BigDecimal total) {}

    private final MenuItemRepository itemRepository;
    private final MenuOptionGroupRepository groupRepository;
    private final MenuOptionRepository optionRepository;

    public OrderPricer(MenuItemRepository itemRepository, MenuOptionGroupRepository groupRepository, MenuOptionRepository optionRepository) {
        this.itemRepository = itemRepository;
        this.groupRepository = groupRepository;
        this.optionRepository = optionRepository;
    }

    public Priced price(UUID storefrontId, List<OrderRequest.Line> requested) {
        Set<UUID> itemIds = requested.stream().map(OrderRequest.Line::itemId).collect(Collectors.toSet());
        Map<UUID, MenuItem> items = itemRepository.findOfStorefrontByIds(storefrontId, itemIds).stream()
            .collect(Collectors.toMap(MenuItem::getId, Function.identity()));
        Map<UUID, List<MenuOptionGroup>> groupsByItem = groupRepository.findOfItems(itemIds).stream()
            .collect(Collectors.groupingBy(g -> g.getItem().getId()));
        Map<UUID, MenuOption> options = optionRepository.findOfItems(itemIds).stream()
            .collect(Collectors.toMap(MenuOption::getId, Function.identity()));

        List<OrderLine> lines = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        int position = 0;
        for (OrderRequest.Line request : requested) {
            MenuItem item = items.get(request.itemId());
            if (item == null || !item.isAvailable()) {
                throw stale();
            }
            OrderLine line = new OrderLine();
            line.setItemId(item.getId());
            line.setName(item.getName());
            line.setUnitPrice(item.getPrice());
            line.setQuantity(request.quantity());
            line.setNote(request.note() == null || request.note().isBlank() ? null : request.note().trim());
            line.setPosition(position++);

            BigDecimal unit = item.getPrice();
            List<UUID> optionIds = request.optionIds() == null ? List.of() : request.optionIds();
            if (new HashSet<>(optionIds).size() != optionIds.size()) {
                throw stale();
            }
            Map<UUID, Integer> pickedPerGroup = new HashMap<>();
            int optionPosition = 0;
            for (UUID optionId : optionIds) {
                MenuOption option = options.get(optionId);
                if (option == null || !option.isAvailable() || !option.getGroup().getItem().getId().equals(item.getId())) {
                    throw stale();
                }
                pickedPerGroup.merge(option.getGroup().getId(), 1, Integer::sum);
                unit = unit.add(option.getPriceDelta());
                OrderLineOption snapshot = new OrderLineOption();
                snapshot.setOptionId(option.getId());
                snapshot.setGroupName(option.getGroup().getName());
                snapshot.setName(option.getName());
                snapshot.setPriceDelta(option.getPriceDelta());
                snapshot.setPosition(optionPosition++);
                line.addOption(snapshot);
            }
            for (MenuOptionGroup group : groupsByItem.getOrDefault(item.getId(), List.of())) {
                int picked = pickedPerGroup.getOrDefault(group.getId(), 0);
                if (picked < group.getMinSelect() || picked > group.getMaxSelect()) {
                    throw new BadRequestException(
                        "Group " + group.getId() + " of item " + item.getId() + " needs " + group.getMinSelect() + ".." + group.getMaxSelect() + " options, got " + picked,
                        "Revisá las opciones de «" + item.getName() + "» (" + group.getName() + ")."
                    );
                }
            }
            BigDecimal lineTotal = unit.multiply(BigDecimal.valueOf(request.quantity()));
            line.setLineTotal(lineTotal);
            total = total.add(lineTotal);
            lines.add(line);
        }
        if (total.compareTo(MAX_TOTAL) > 0) {
            throw new BadRequestException("Order total " + total + " is above the maximum", "El pedido supera el importe máximo.");
        }
        if (total.signum() <= 0) {
            throw new BadRequestException("Order total is not positive", "El pedido no tiene ningún importe para pagar.");
        }
        return new Priced(lines, total);
    }

    private static BadRequestException stale() {
        return new BadRequestException(
            "Order references an unknown, foreign or unavailable dish or option",
            "Algún producto del carrito ya no está disponible o cambió. Actualizá el menú e intentá de nuevo."
        );
    }
}
